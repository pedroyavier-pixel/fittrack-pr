import WebKit
import UIKit
import SafariServices

@MainActor
final class HomeController: UIViewController, WKUIDelegate, WKNavigationDelegate {
    static var pending: String?
    private var web: WKWebView!
    private var mask: UIView?
    private let rest = RestController.shared

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(LocalAssets(), forURLScheme: "fittrack")
        let bridge = NativeBridge()
        bridge.controller = self
        configuration.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "fittrack")
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.allowsInlineMediaPlayback = true
        web = WKWebView(frame: .zero, configuration: configuration)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(white: 0.063, alpha: 1)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        view = web
        let events = NotificationCenter.default
        events.addObserver(self, selector: #selector(sync), name: RestController.changed, object: nil)
        events.addObserver(self, selector: #selector(sync), name: .init("FitTrackOpen"), object: nil)
        events.addObserver(self, selector: #selector(sync), name: UIApplication.didBecomeActiveNotification, object: nil)
        events.addObserver(self, selector: #selector(cover), name: UIApplication.didEnterBackgroundNotification, object: nil)
        events.addObserver(self, selector: #selector(unavailable), name: .init("FitTrackActivityUnavailable"), object: nil)
        web.load(URLRequest(url: LocalAssets.home))
    }

    @objc private func cover() {
        guard mask == nil else { return }
        let screen = UIView(frame: view.bounds)
        screen.backgroundColor = web.backgroundColor
        screen.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(screen)
        mask = screen
    }
    @objc private func sync() {
        guard UIApplication.shared.applicationState == .active else { return }
        mask?.removeFromSuperview()
        mask = nil
        guard LocalAssets.isHome(web.url), !web.isLoading else { return }
        web.evaluateJavaScript("window.dispatchEvent(new Event('fittrack-ios-sync'))")
        forwardPending()
    }
    func forwardPending() {
        guard let kind = Self.pending, LocalAssets.isHome(web.url) else { return }
        web.callAsyncJavaScript("return window.fitTrackOpen?.(kind) === true", arguments: ["kind": kind],
                                in: nil, in: .page) { result in
            if case .success(let handled) = result, (handled as? Bool) == true,
               Self.pending == kind { Self.pending = nil }
        }
    }
    @objc private func unavailable() {
        web.evaluateJavaScript("window.dispatchEvent(new Event('fittrack-ios-unavailable'))")
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: LocalAssets.home))
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        sync()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-FitTrackSmoke") { runSmokeCheck(webView) }
        #endif
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if LocalAssets.isHome(action.request.url), action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated, let url = action.request.url, url.scheme == "https",
           url.host != nil, url.user == nil, url.password == nil {
            present(SFSafariViewController(url: url), animated: true)
        }
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard presentedViewController == nil else { completionHandler(false); return }
        let alert = UIAlertController(title: "FitTrack", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Confirmar", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard presentedViewController == nil else { completionHandler(); return }
        let alert = UIAlertController(title: "FitTrack", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func share(file: String, text: String) throws {
        guard presentedViewController == nil, text.utf8.count < 24_000_000,
              file.range(of: #"^fittrack-pr-[0-9]{4}-[0-9]{2}-[0-9]{2}\.(csv|json)$"#,
                         options: .regularExpression) != nil else { throw URLError(.badURL) }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
        let url = folder.appendingPathComponent(file)
        try Data(text.utf8).write(to: url, options: [.atomic, .completeFileProtection])
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: folder) }
        present(sheet, animated: true)
    }
}

// El único interlocutor autorizado es el documento principal empaquetado.
@MainActor
private final class NativeBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var controller: HomeController?
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let controller, message.frameInfo.isMainFrame,
              LocalAssets.isHome(message.frameInfo.request.url), LocalAssets.isHome(message.webView?.url),
              let body = message.body as? [String: Any], let op = body["op"] as? String else {
            replyHandler(nil, "Origen no permitido")
            return
        }
        Task { @MainActor in
            let rest = RestController.shared
            switch op {
            case "rest":
                guard let id = body["id"] as? String, let session = UUID(uuidString: id),
                      let end = body["until"] as? Int64, end > 0, end <= Date().milliseconds + RestState.maximum else {
                    replyHandler(nil, "Descanso inválido")
                    return
                }
                let result = await rest.sync(session: session, end: end)
                replyHandler(["until": result], nil)
            case "stop":
                await rest.stop()
                replyHandler(true, nil)
            case "logout":
                await rest.reset()
                replyHandler(true, nil)
            case "status":
                replyHandler(await rest.status(), nil)
            case "notifications":
                guard let enabled = body["enabled"] as? Bool, let scope = body["scope"] as? String,
                      ["rest", "workout"].contains(scope) else { replyHandler(nil, "Opción inválida"); return }
                await rest.authorize(rest: scope == "rest", enabled: enabled)
                replyHandler(await rest.status(), nil)
            case "plan":
                if let items = body["items"] as? [[String: Any]] { rest.plan(items) }
                replyHandler(true, nil)
            case "ready":
                controller.forwardPending()
                replyHandler(true, nil)
            case "settings":
                guard let url = URL(string: UIApplication.openSettingsURLString),
                      await UIApplication.shared.open(url) else {
                    replyHandler(nil, "No se pudieron abrir los ajustes de FitTrack.")
                    return
                }
                replyHandler(true, nil)
            case "share":
                do {
                    try controller.share(file: body["file"] as? String ?? "", text: body["text"] as? String ?? "")
                    replyHandler(true, nil)
                } catch { replyHandler(nil, "No se pudo compartir el archivo.") }
            default:
                replyHandler(nil, "Acción desconocida")
            }
        }
    }
}

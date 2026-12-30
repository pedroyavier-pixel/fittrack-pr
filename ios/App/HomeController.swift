import WebKit
import UIKit
import SafariServices

// WebKit puede restablecer el número de toques de su propio reconocedor.
// Observa el gesto sin retrasar los botones ni sustituir el delegado de WebKit.
final class SingleTouchGuard: UIGestureRecognizer {
    private var fingers = Set<UITouch>()
    private weak var pausedPan: UIPanGestureRecognizer?

    init(scroll: UIScrollView) {
        super.init(target: nil, action: nil)
        allowedTouchTypes = [NSNumber(value: UITouch.TouchType.direct.rawValue)]
        delaysTouchesBegan = false
        delaysTouchesEnded = false
        cancelsTouchesInView = false
        scroll.addGestureRecognizer(self)
    }

    override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool { false }
    override func canPrevent(_ preventedGestureRecognizer: UIGestureRecognizer) -> Bool { false }

    func updateTouches(_ count: Int) {
        if count == 0 {
            pausedPan?.isEnabled = true
            pausedPan = nil
        } else if count >= 2, let scroll = view as? UIScrollView, pausedPan == nil {
            if #available(iOS 17.4, *) { scroll.stopScrollingAndZooming() }
            if scroll.panGestureRecognizer.isEnabled {
                pausedPan = scroll.panGestureRecognizer
                pausedPan?.isEnabled = false
            }
        }
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        fingers.formUnion(touches)
        updateTouches(fingers.count)
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
        fingers.subtract(touches)
        updateTouches(fingers.count)
        if fingers.isEmpty { state = .failed }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
        touchesEnded(touches, with: event)
    }

    override func reset() {
        super.reset()
        fingers.removeAll()
        updateTouches(0)
    }
}

@MainActor
final class HomeController: UIViewController, WKUIDelegate, WKNavigationDelegate {
    static var pending: String?
    // Un enlace puede llegar antes de que se inicie React. Se consume una sola vez.
    fileprivate static var pendingSignIn: [String: String]?
    static func receiveSignIn(_ url: URL) {
        guard let message = SignIn.parse(url) else { return }
        pendingSignIn = message
        NotificationCenter.default.post(name: .init("FitTrackOpen"), object: nil)
    }
    private var web: WKWebView!
    private var mask: UIView?
    private let startup = UIView()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let status = UILabel()
    private let retry = UIButton(type: .system)
    private var opening: WKNavigation?
    private var needsLoad = true
    private let rest = RestController.shared

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(LocalAssets(), forURLScheme: "fittrack")
        let bridge = NativeBridge()
        bridge.controller = self
        configuration.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "fittrack")
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.allowsInlineMediaPlayback = true
        configuration.ignoresViewportScaleLimits = false
        web = WKWebView(frame: .zero, configuration: configuration)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(white: 0.063, alpha: 1)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        _ = SingleTouchGuard(scroll: web.scrollView)
        configureSingleTouch()
        web.allowsLinkPreview = false
        let container = UIView()
        container.backgroundColor = web.backgroundColor
        view = container
        for layer in [web!, startup] {
            layer.frame = container.bounds
            layer.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            container.addSubview(layer)
        }
        configureStartup()
        let events = NotificationCenter.default
        events.addObserver(self, selector: #selector(sync), name: RestController.changed, object: nil)
        events.addObserver(self, selector: #selector(sync), name: .init("FitTrackOpen"), object: nil)
        events.addObserver(self, selector: #selector(sync), name: UIApplication.didBecomeActiveNotification, object: nil)
        events.addObserver(self, selector: #selector(uncover), name: UIApplication.willEnterForegroundNotification, object: nil)
        events.addObserver(self, selector: #selector(cover), name: UIApplication.didEnterBackgroundNotification, object: nil)
        events.addObserver(self, selector: #selector(unavailable), name: .init("FitTrackActivityUnavailable"), object: nil)
    }

    private func configureSingleTouch() {
        let scroll = web.scrollView
        scroll.minimumZoomScale = 1
        scroll.maximumZoomScale = 1
        scroll.pinchGestureRecognizer?.isEnabled = false
        scroll.bouncesZoom = false
    }

    private func configureStartup() {
        startup.backgroundColor = web.backgroundColor
        let orange = UIColor(red: 1, green: 0.48, blue: 0.1, alpha: 1)
        spinner.color = orange
        status.text = "Abriendo FitTrack…"
        status.font = .preferredFont(forTextStyle: .headline)
        status.adjustsFontForContentSizeCategory = true
        status.textAlignment = .center
        status.numberOfLines = 0
        var button = UIButton.Configuration.filled()
        button.title = "Reintentar"
        button.baseBackgroundColor = orange
        button.baseForegroundColor = .black
        button.buttonSize = .large
        retry.configuration = button
        retry.addTarget(self, action: #selector(openHome), for: .touchUpInside)
        retry.isHidden = true
        let stack = UIStackView(arrangedSubviews: [spinner, status, retry])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        startup.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: startup.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: startup.centerYAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualTo: startup.widthAnchor, constant: -48)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        sync()
    }

    @objc private func openHome() {
        needsLoad = false
        startup.isHidden = false
        web.accessibilityElementsHidden = true
        status.text = "Abriendo FitTrack…"
        retry.isHidden = true
        spinner.startAnimating()
        opening = web.load(URLRequest(url: LocalAssets.home))
        guard let navigation = opening else { showFailure(); return }
        // Un recurso que nunca responde también debe ofrecer una salida.
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self, weak navigation] in
            guard let self, let navigation, self.opening === navigation else { return }
            self.showFailure()
        }
    }

    private func showFailure() {
        opening = nil
        spinner.stopAnimating()
        status.text = "No se pudo abrir FitTrack."
        retry.isHidden = false
        UIAccessibility.post(notification: .screenChanged, argument: status)
    }

    private func checkContent(_ navigation: WKNavigation) {
        // didFinish solo confirma que terminó el documento. React puede tardar algo más.
        web.evaluateJavaScript("!!document.querySelector('#root > *')") { [weak self] result, _ in
            guard let self, self.opening === navigation else { return }
            guard result as? Bool == true else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in
                    guard let self, self.opening === navigation else { return }
                    self.checkContent(navigation)
                }
                return
            }
            self.opening = nil
            // El primer dibujo de la página aplica los límites del viewport.
            self.configureSingleTouch()
            self.spinner.stopAnimating()
            self.startup.isHidden = true
            self.web.accessibilityElementsHidden = false
            self.sync()
            if ProcessInfo.processInfo.arguments.contains("-FitTrackCheckUI") {
                self.checkVisibleContent(self.web)
            }
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("-FitTrackSmoke") { self.runSmokeCheck(self.web) }
            #endif
        }
    }

    @objc private func cover() {
        guard mask == nil else { return }
        let screen = UIView(frame: view.bounds)
        screen.backgroundColor = web.backgroundColor
        screen.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(screen)
        mask = screen
    }
    @objc private func uncover() {
        if mask != nil { configureSingleTouch() }
        mask?.removeFromSuperview()
        mask = nil
    }
    @objc private func sync() {
        guard view.window != nil, UIApplication.shared.applicationState == .active else { return }
        uncover()
        if needsLoad { openHome(); return }
        guard startup.isHidden, LocalAssets.isHome(web.url), !web.isLoading else { return }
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
        if opening != nil { showFailure(); return }
        needsLoad = true
        sync()
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if let navigation, navigation === opening { showFailure() }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if let navigation, navigation === opening { showFailure() }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let navigation, navigation === opening else { return }
        checkContent(navigation)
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
            case "takeSignIn":
                let link = HomeController.pendingSignIn
                HomeController.pendingSignIn = nil
                replyHandler(link ?? [:], nil)
            case "challenge":
                guard let verifier = body["verifier"] as? String, let hash = SignIn.challenge(verifier) else {
                    replyHandler(nil, "Solicitud de acceso inválida")
                    return
                }
                replyHandler(hash, nil)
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

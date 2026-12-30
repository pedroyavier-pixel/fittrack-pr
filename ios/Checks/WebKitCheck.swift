// swiftc ios/App/LocalAssets.swift ios/Checks/WebKitCheck.swift -o .../check
// Ejecutar con una copia de Web junto al ejecutable, sin iniciar sesión.
import AppKit
import WebKit
import Foundation

@main
@MainActor
final class WebKitCheck: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    private var web: WKWebView!
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let probe = WebKitCheck()
        probe.load()
        DispatchQueue.main.asyncAfter(deadline: .now()+35) { print("Tiempo agotado");exit(1) }
        withExtendedLifetime(probe) { app.run() }
    }
    func load() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.setURLSchemeHandler(LocalAssets(), forURLScheme: "fittrack")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "fittrack")
        config.userContentController.addUserScript(WKUserScript(source: """
        window.errors=[];
        window.addEventListener('error',e=>window.errors.push(e.message));
        document.addEventListener('securitypolicyviolation',e=>window.errors.push(e.violatedDirective));
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x:0,y:0,width:390,height:844),configuration:config)
        web.navigationDelegate = self
        web.load(URLRequest(url:LocalAssets.home))
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, LocalAssets.isHome(message.frameInfo.request.url),
              LocalAssets.isHome(message.webView?.url) else { replyHandler(nil,"origen"); return }
        replyHandler(true,nil)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        print(error.localizedDescription);exit(1)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript("""
        for(let i=0; i<60 && !document.querySelector(".auth-page input");i++)
          await new Promise(resolve=>setTimeout(resolve,100));
        if(!document.querySelector(".auth-page input")) return 'Fallo de inicio '+window.errors.slice(0,4).join('|')+' '+document.body.innerText.slice(0,65);
        if(!crypto.randomUUID() || !await window.webkit.messageHandlers.fittrack.postMessage({op:"status"}))return "Sin puente";
        localStorage.setItem("test","ok");
        if(localStorage.getItem("test")!=="ok")return "Sin almacenamiento";
        const r=await fetch("/rig/FitTrack.glb?v=4");
        const header=await (await r.blob()).slice(0,4).text();
        if(!r.ok||header!=="glTF")return "Fallo GLB "+r.status+' '+r.type+' '+header;
        return window.errors.length?window.errors.join('|'):"OK";
        """,arguments:[:],in: nil, in: .page){ result in
            switch result {
            case .success(let value):
                print(value)
                exit(value as? String == "OK" ? 0 : 1)
            case .failure(let error): print(error.localizedDescription);exit(1)
            }
        }
    }
}

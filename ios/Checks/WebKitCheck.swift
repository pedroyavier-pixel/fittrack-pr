// swiftc ios/App/LocalAssets.swift ios/App/SignIn.swift ios/Checks/WebKitCheck.swift -o .../check
// Ejecutar con una copia de Web junto al ejecutable, sin iniciar sesión.
import AppKit
import WebKit
import Foundation

@main
@MainActor
final class WebKitCheck: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    private var web: WKWebView!
    private var callback: [String:String]?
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
        window.testUser={id:"fake-user",email:"local@example.invalid",aud:"authenticated",user_metadata:{}};
        window.testProfile={id:"fixture",user_id:"fake-user",updated_at:new Date().toISOString(),
                            data:{name:"Alex",unit:"lb",startDate:"2026-04-03",onboardingRequired:false}};
        // Ningún correo o dato de prueba sale del proceso. Se utiliza el SDK real.
        const localFetch = window.fetch.bind(window);
        window.fetch = async (req,init) => {
          const url = new URL(req.url || req, location.href);
          if(url.protocol==='fittrack:') return localFetch(req,init);
          const json = obj => new Response(JSON.stringify(obj), {headers:{'Content-Type':'application/json'}});
          if (url.pathname === '/auth/v1/otp') {
            const body=JSON.parse(init.body);
            const dest = new URL(url.searchParams.get('redirect_to'));
            if (body.create_user || body.code_challenge_method !== "s256" || body.code_challenge.length!==43 ||
                dest.origin+dest.pathname!=="https://pedroyavier-pixel.github.io/fittrack-pr/iphone/") throw Error('Solicitud');
            window.testState=dest.searchParams.get('ft_state');
            window.expectedChallenge=body.code_challenge;
            return json({});
          }
          if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
            const body=JSON.parse(init.body);
            const digest=await webkit.messageHandlers.fittrack.postMessage({op:"challenge",verifier:body.code_verifier});
            if (body.auth_code !== window.testCode || digest !== window.expectedChallenge) throw Error('PKCE');
            window.testExchanged = true;
            return json({access_token:"synthetic",refresh_token:"synthetic",token_type:"bearer",
                         expires_in:3600,user:window.testUser});
          }
          if (url.pathname === "/auth/v1/user") {
            if(init?.method==="PUT") {
              const body=JSON.parse(init.body);
              if(body.password!=="only-a-local-test" || body.current_password) throw Error('Cambio de contraseña');
              window.didUpdate=true;
            }
            return json(window.testUser);
          }
          if (url.pathname === "/rest/v1/fittrack_user_profiles") {
            if(init?.method==="POST") window.testProfile=JSON.parse(init.body);
            return json([window.testProfile]);
          }
          return json([]);
        };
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
        guard let body = message.body as? [String:Any] else { replyHandler(nil,"mensaje"); return }
        switch body["op"] as? String {
        case "challenge":
            replyHandler(SignIn.challenge(body["verifier"] as? String ?? ""), nil)
        case "takeSignIn":
            replyHandler(callback ?? [:], nil)
            callback = nil
        case "testReturn":
            guard let string = body["url"] as? String, let url = URL(string: string),
                  let result = SignIn.parse(url) else { replyHandler(nil,"retorno"); return }
            callback = result
            replyHandler(true, nil)
        default: replyHandler(true,nil)
        }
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
        const fireTouch=(type,count)=>{
          const event=new Event(type,{bubbles:true,cancelable:true});
          Object.defineProperty(event,"touches",{value:Array(count)});
          return document.body.dispatchEvent(event);
        };
        const locked=()=>getComputedStyle(document.documentElement).overflowY==="hidden";
        if(!fireTouch("touchstart",1) || fireTouch("touchstart",2) ||
           fireTouch("gesturestart",2) || fireTouch("gesturechange",2) || !locked() ||
           fireTouch("touchend",1) || fireTouch("touchmove",1) || fireTouch("touchend",0))
          return "Falló el bloqueo de dos dedos";
        if(!fireTouch("touchstart",1) || locked() || !fireTouch("touchend",0))
          return "El siguiente toque quedó bloqueado";
        const r=await fetch("/rig/FitTrack.glb?v=4");
        const header=await (await r.blob()).slice(0,4).text();
        if(!r.ok||header!=="glTF")return "Fallo GLB "+r.status+' '+r.type+' '+header;
        const wait=()=>new Promise(r=>setTimeout(r,80));
        const btn=t=>[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===t);
        btn("Entrar con un enlace por correo").click();
        await wait();
        const field=document.querySelector('input[type=email]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,"local@example.invalid");
        field.dispatchEvent(new Event("input",{bubbles:true}));
        await wait();
        btn("Recibir enlace de acceso").click();
        for (let n=0;n<30&&!window.testState;n++) await wait();
        if(!window.testState) return "No se generó un enlace PKCE";
        await wait();
        window.testCode=crypto.randomUUID();
        const url='com.pedroyavier.fittrackpr://auth/callback?state='+window.testState+'&code='+window.testCode;
        await window.webkit.messageHandlers.fittrack.postMessage({op:'testReturn',url});
        window.dispatchEvent(new Event('fittrack-ios-sync'));
        for (let n=0;n<40&&document.querySelector(".auth-page");n++) await wait();
        if (!window.testExchanged || document.querySelector(".auth-page") || !document.querySelector('#root > *'))
          return "No se completó el acceso simulado";
        const avatar=()=>document.querySelector('[aria-label="Abrir ajustes de perfil"]');
        for(let n=0;n<50 && !avatar();n++) await wait();
        if(!avatar()) return "Sin acceso a los ajustes";
        avatar().click();
        for(let n=0;n<40 && !btn("Editar perfil");n++) await wait();
        if(!btn("Editar perfil")) return "Sin editor de perfil";
        btn("Editar perfil").click();
        await wait();
        const name=document.querySelector('.account-editor input[autocomplete=name]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(name,"Sam");
        name.dispatchEvent(new Event("input",{bubbles:true}));
        await wait();
        btn("Guardar perfil").click();
        for(let n=0;n<50 && window.testProfile.data.name!=="Sam";n++) await wait();
        if(window.testProfile.data.name!=="Sam" || window.testProfile.user_id!==window.testUser.id)
          return "No se guardó el perfil de prueba";
        btn("Cambiar contraseña").click();
        await wait();
        if(document.documentElement.scrollWidth>innerWidth+1) return "Ancho de los ajustes";
        document.querySelector("#password").value=document.querySelector("#confirm").value="only-a-local-test";
        btn("Guardar contraseña").click();
        for(let n=0;n<40 && !document.querySelector(".account-success");n++) await wait();
        if(!window.didUpdate || !document.querySelector(".account-success") ||
           JSON.stringify(localStorage).includes("only-a-local-test")) return "Cambio de contraseña tras el enlace";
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

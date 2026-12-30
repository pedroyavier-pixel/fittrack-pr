#if DEBUG
import WebKit

extension HomeController {
    // Solo para el simulador de integración. No abre una cuenta ni crea registros.
    func runSmokeCheck(_ web: WKWebView) {
        #if targetEnvironment(simulator)
        let script = """
        for(let n=0;n<120&&!document.querySelector('.auth-page input');n++)
          await new Promise(resolve=>setTimeout(resolve,100));
        if(!document.querySelector('.auth-page input')) return 'sin formulario';
        const model=await fetch('/rig/FitTrack.glb?v=4');
        if(!model.ok || await (await model.blob()).slice(0,4).text() !== 'glTF') return 'sin modelo';
        const api=window.webkit.messageHandlers.fittrack;
        const status=await api.postMessage({op:'status'});
        if(typeof status.island!=='boolean')return 'sin estado de iOS';
        const until=Date.now()+60000;
        const result=await api.postMessage({op:'rest',id:crypto.randomUUID(),until});
        if(result.until!==until)return 'sin reloj';
        await api.postMessage({op:'stop'});
        return 'OK';
        """
        web.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .page) { result in
            let outcome: String
            switch result {
            case .success(let answer): outcome = answer as? String ?? "Respuesta vacía"
            case .failure(let error): outcome = error.localizedDescription
            }
            try? outcome.write(to: URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("fittrack-check"),
                               atomically: true, encoding: .utf8)
        }
        #endif
    }
}
#endif

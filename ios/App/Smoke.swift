#if DEBUG
import ActivityKit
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
        const id=crypto.randomUUID();
        const result=await api.postMessage({op:'rest',id,until});
        if(result.until!==until)return 'sin reloj';
        await api.postMessage({op:'stop'});
        await api.postMessage({op:'rest',id,until});
        return id;
        """
        web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            let outcome: String
            switch result {
            case .success(let answer):
                guard let value = answer as? String, let session = UUID(uuidString: value) else {
                    self.recordCheck(answer as? String ?? "Respuesta vacía")
                    return
                }
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 800_000_000)
                    let key = session.uuidString
                    guard let active = Activity<RestAttributes>.activities.first(where: { $0.attributes.key == key }) else {
                        self.recordCheck("Sin actividad de descanso en el simulador")
                        return
                    }
                    let end = active.content.state.end.milliseconds
                    let clock = RestController.shared
                    await clock.adjust(key: key, extend: true)
                    guard await clock.sync(session: session, end: end) == end + 15_000 else {
                        self.recordCheck("No se sumaron 15 segundos")
                        return
                    }
                    await clock.adjust(key: key, extend: false)
                    guard await clock.sync(session: session, end: end) == 0 else {
                        self.recordCheck("No se pudo saltar el descanso")
                        return
                    }
                    // La apertura en frío de otra app en el simulador de CI puede tardar más de 90 s.
                    let displayEnd = Date().milliseconds + 600_000
                    _ = await clock.sync(session: session, end: displayEnd)
                    try? await Task.sleep(nanoseconds: 2_000_000_000)
                    guard Activity<RestAttributes>.activities.contains(where: {
                        $0.attributes.key == key && $0.content.state.end.milliseconds == displayEnd
                    }) else { self.recordCheck("No se reactivó el contador"); return }
                    self.recordCheck("OK")
                }
                return
            case .failure(let error): outcome = error.localizedDescription
            }
            self.recordCheck(outcome)
        }
        #endif
    }
    private func recordCheck(_ outcome: String) {
        try? outcome.write(to: URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("fittrack-check"),
                           atomically: true, encoding: .utf8)
    }
}
#endif

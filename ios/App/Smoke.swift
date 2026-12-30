import WebKit
import UIKit

extension HomeController {
    private func touchCheck(_ web: WKWebView) -> String {
        let scroll = web.scrollView
        guard let observer = scroll.gestureRecognizers?.compactMap({ $0 as? SingleTouchGuard }).first,
              observer.isEnabled else { return "GUARD" }
        // Ejecutar la misma transición que con los dedos, sin inyectar eventos
        // en los botones ni modificar ningún dato de la cuenta.
        guard observer.numberOfTouches == 0 else { return "BUSY" }
        let pan = scroll.panGestureRecognizer
        let wasEnabled = pan.isEnabled
        observer.updateTouches(1)
        let first = pan.isEnabled == wasEnabled
        observer.updateTouches(2)
        let held = !pan.isEnabled
        observer.updateTouches(1)
        let stillHeld = !pan.isEnabled
        observer.updateTouches(0)
        var failures: [String] = []
        if !wasEnabled || !first || !held || !stillHeld || !pan.isEnabled { failures.append("PAN") }
        if scroll.minimumZoomScale != 1 || scroll.maximumZoomScale != 1 || scroll.zoomScale != 1 {
            failures.append("SCALE")
        }
        if scroll.bouncesZoom { failures.append("BOUNCE") }
        return failures.isEmpty ? "OK" : failures.joined(separator: "-")
    }

    // Solo con el argumento de Xcode -FitTrackCheckUI. Se guarda el resultado y
    // el PID para distinguir arranques, nunca una captura ni datos de la sesión.
    func checkVisibleContent(_ web: WKWebView) {
        web.callAsyncJavaScript("""
        for (let n = 0; n < 50; n++) {
          if (testLink && !document.querySelector('.auth-page [role=status]')) {
            await new Promise(resolve=>setTimeout(resolve,100));
            continue;
          }
          for (const el of document.querySelectorAll('#root input, #root button')) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || el.disabled) continue;
            const x = r.left + r.width/2, y = r.top + r.height/2;
            if (el.contains(document.elementFromPoint(x, y))) return [x, y];
          }
          await new Promise(resolve=>setTimeout(resolve,100));
        }
        return [];
        """, arguments: ["testLink": ProcessInfo.processInfo.arguments.contains("-FitTrackCheckLink")],
           in: nil, in: .page) { [weak self] result in
            guard let self, case .success(let value) = result, let point = value as? [Double],
                  point.count == 2, web.window?.windowScene?.activationState == .foregroundActive,
                  let hit = self.view.hitTest(CGPoint(x: point[0], y: point[1]), with: nil),
                  hit.isDescendant(of: web) else { return }
            let config = WKSnapshotConfiguration()
            config.snapshotWidth = 64
            web.takeSnapshot(with: config) { image, _ in
                guard let pixels = image?.cgImage else { return }
                var grey = [UInt8](repeating: 0, count: 64 * 96)
                let visible = grey.withUnsafeMutableBytes { data -> Bool in
                    guard let ctx = CGContext(data: data.baseAddress, width: 64, height: 96, bitsPerComponent: 8,
                                              bytesPerRow: 64, space: CGColorSpaceCreateDeviceGray(),
                                              bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
                    ctx.draw(pixels, in: CGRect(x: 0, y: 0, width: 64, height: 96))
                    return data.filter { $0 > 90 }.count > 24
                }
                let file = FileManager.default.temporaryDirectory.appendingPathComponent("fittrack-visible")
                let status = visible ? self.touchCheck(web) : "BLANK"
                try? "\(ProcessInfo.processInfo.processIdentifier) \(status)".write(to: file, atomically: true, encoding: .utf8)
            }
        }
    }
}

#if DEBUG
import ActivityKit

extension HomeController {
    // Solo para el simulador de integración. No abre una cuenta ni crea registros.
    func runSmokeCheck(_ web: WKWebView) {
        #if targetEnvironment(simulator)
        guard touchCheck(web) == "OK" else {
            recordCheck("Los gestos de dos dedos siguen habilitados")
            return
        }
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

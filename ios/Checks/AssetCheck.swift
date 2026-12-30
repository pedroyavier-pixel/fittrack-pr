import Foundation

@main
struct AssetCheck {
    static func main() throws {
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: dir) }
        let app = dir.appendingPathComponent("FitTrack.app", isDirectory: true)
        let web = app.appendingPathComponent("Web", isDirectory: true)
        try fm.createDirectory(at: web.appendingPathComponent("assets"), withIntermediateDirectories: true)
        let alias = dir.appendingPathComponent("alias", isDirectory: true)
        try fm.createSymbolicLink(at: alias, withDestinationURL: app)
        let marker = Data("FitTrack".utf8)
        for path in ["/index.html", "/assets/index-1_a.js", "/assets/index-2.css"] {
            let file = web.appendingPathComponent(String(path.dropFirst()))
            try marker.write(to: file)
            for base in [app, alias, web.appendingPathComponent("..", isDirectory: true)] {
                guard let resource = LocalAssets.resource(path, in: base) else {
                    fatalError("Se rechazó un recurso local válido")
                }
                let data = try Data(contentsOf: resource)
                precondition(data == marker)
            }
        }
        let other = app.appendingPathComponent("WebExtra", isDirectory: true)
        try fm.createDirectory(at: other, withIntermediateDirectories: true)
        let file = other.appendingPathComponent("extra.js")
        try marker.write(to: file)
        try fm.createSymbolicLink(at: web.appendingPathComponent("outside.js"), withDestinationURL: file)
        for path in ["/outside.js", "/../WebExtra/extra.js", "/assets/../../WebExtra/extra.js",
                     "/%2e%2e/extra.js", "index.html", "/assets/evil\\file.js"] {
            precondition(LocalAssets.resource(path, in: alias) == nil)
        }
        precondition(LocalAssets.isHome(LocalAssets.home))
        precondition(!LocalAssets.isHome(URL(string: "fittrack://other/index.html")))
        precondition(!LocalAssets.isHome(URL(string: "fittrack://app/index.html?a=1")))
        let state = UUID().uuidString, code = UUID().uuidString
        let callback = "com.pedroyavier.fittrackpr://auth/callback?state=\(state)"
        let valid = callback + "&code=\(code)"
        precondition(SignIn.parse(URL(string: valid)!) == ["state": state, "code": code])
        precondition(SignIn.parse(URL(string: callback + "&error=expired")!)?["error"] == "expired")
        for bad in [valid + "&code=\(code)", valid + "#access_token=xxx",
                    valid.replacingOccurrences(of: "//auth", with: "//bad@auth"),
                    valid.replacingOccurrences(of: "//auth", with: "//other"),
                    valid.replacingOccurrences(of: "/callback", with: "/other"),
                    callback + "&access_token=xxx", callback + "&code=not-a-code"] {
            precondition(SignIn.parse(URL(string: bad)!) == nil)
        }
        // Ejemplo público de S256 de RFC 7636, apéndice B.
        precondition(SignIn.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") ==
                     "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
        precondition(SignIn.challenge("incorrecto") == nil)
        print("Retorno de iPhone OK · formato estricto y PKCE S256")
        print("Recursos OK · rutas equivalentes, límites de Web y origen local")
    }
}

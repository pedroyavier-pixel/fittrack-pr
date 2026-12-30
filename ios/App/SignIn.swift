import CryptoKit
import Foundation

enum SignIn {
    // Este esquema público solo acepta el retorno PKCE. El origen privado fittrack://app
    // sigue reservado a WebKit. Nunca se navega a una URL recibida del exterior.
    static func parse(_ url: URL) -> [String: String]? {
        guard url.absoluteString.utf8.count <= 220,
              let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              parts.scheme == "com.pedroyavier.fittrackpr", parts.host == "auth",
              parts.user == nil, parts.password == nil, parts.port == nil,
              parts.percentEncodedPath == "/callback", parts.fragment == nil,
              let items = parts.queryItems, items.count == 2,
              let state = items.first(where: { $0.name == "state" })?.value,
              UUID(uuidString: state) != nil else { return nil }
        if let code = items.first(where: { $0.name == "code" })?.value,
           UUID(uuidString: code) != nil {
            return ["state": state, "code": code]
        }
        if items.contains(where: { $0.name == "error" && $0.value == "expired" }) {
            return ["state": state, "error": "expired"]
        }
        return nil
    }

    // WebKit puede omitir crypto.subtle en un esquema local.
    static func challenge(_ verifier: String) -> String? {
        guard (43...128).contains(verifier.utf8.count),
              verifier.range(of: #"[^A-Za-z0-9._~-]"#, options: .regularExpression) == nil else { return nil }
        return Data(SHA256.hash(data: Data(verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

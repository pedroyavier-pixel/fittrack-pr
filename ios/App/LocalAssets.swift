import Foundation
import WebKit

// Origen privado e inmutable. No se abre un puerto ni se descarga código en ejecución.
final class LocalAssets: NSObject, WKURLSchemeHandler {
    static let home = URL(string: "fittrack://app/index.html")!
    static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css",
                        "glb": "model/gltf-binary", "png": "image/png", "jpg": "image/jpeg",
                        "svg": "image/svg+xml", "webp": "image/webp", "woff2": "font/woff2",
                        "webmanifest": "application/manifest+json", "json": "application/json"]
    static func isHome(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme == home.scheme && url.host == home.host && url.port == nil &&
               url.user == nil && url.password == nil && url.path == home.path && url.query == nil
    }

    // En un iPhone, /var y /private/var pueden identificar el mismo contenedor.
    // Comparar la ruta original con una normalizada rechaza incluso index.html.
    static func resource(_ path: String, in bundle: URL) -> URL? {
        guard path.range(of: #"^/[a-zA-Z0-9_./-]+$"#, options: .regularExpression) != nil,
              !path.contains("..") else { return nil }
        let root = bundle.appendingPathComponent("Web", isDirectory: true)
            .standardizedFileURL.resolvingSymlinksInPath()
        let file = root.appendingPathComponent(String(path.dropFirst()))
            .standardizedFileURL.resolvingSymlinksInPath()
        return file.path.hasPrefix(root.path + "/") ? file : nil
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.scheme == Self.home.scheme, url.host == Self.home.host,
              task.request.httpMethod == "GET", let bundle = Bundle.main.resourceURL,
              let type = Self.types[url.pathExtension],
              let path = url.path.removingPercentEncoding,
              let file = Self.resource(path, in: bundle) else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        guard let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        // fetch() y el cargador GLTF necesitan un estado 200 también en un esquema propio.
        let mime = type.hasPrefix("text/") ? type + "; charset=utf-8" : type
        guard let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                            headerFields: ["Content-Type": mime, "Content-Length": String(data.count),
                                                           "X-Content-Type-Options": "nosniff"]) else {
            task.didFailWithError(URLError(.badServerResponse))
            return
        }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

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

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.scheme == Self.home.scheme, url.host == Self.home.host,
              task.request.httpMethod == "GET", let bundle = Bundle.main.resourceURL,
              let type = Self.types[url.pathExtension],
              let path = url.path.removingPercentEncoding,
              path.range(of: #"^/[a-zA-Z0-9_./-]+$"#, options: .regularExpression) != nil,
              !path.contains("..") else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        let root = bundle.appendingPathComponent("Web", isDirectory: true)
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let encoding = type.hasPrefix("text/") ? "utf-8" : nil
        task.didReceive(URLResponse(url: url, mimeType: type, expectedContentLength: data.count, textEncodingName: encoding))
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

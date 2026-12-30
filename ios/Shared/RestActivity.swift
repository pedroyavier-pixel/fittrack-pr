import ActivityKit
import AppIntents
import Foundation

struct RestAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var start: Date
        var end: Date
    }
    let key: String
}

// iOS ejecuta LiveActivityIntent en el proceso de la app. No se necesita App Group.
struct ChangeRestIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Ajustar descanso"
    static var isDiscoverable: Bool { false }
    static var openAppWhenRun: Bool { false }

    @Parameter(title: "Descanso") var key: String
    @Parameter(title: "Añadir 15 segundos") var extend: Bool

    init() {}
    init(key: String, extend: Bool) {
        self.key = key
        self.extend = extend
    }
    func perform() async throws -> some IntentResult {
        #if !REST_WIDGET
        await RestController.shared.adjust(key: key, extend: extend)
        #endif
        return .result()
    }
}

import Foundation

/// Fechas absolutas en milisegundos. Así la cuenta no depende de que WebKit siga ejecutándose.
struct RestState: Codable, Equatable {
    let session: UUID
    let sourceEnd: Int64
    var end: Int64

    static let maximum: Int64 = 60 * 60 * 1000
    static func resolve(previous: RestState?, session: UUID, deadline: Int64, now: Int64) -> RestState? {
        guard deadline > 0, deadline <= now + maximum else { return nil }
        // En segundo plano los botones de iOS pueden modificar la hora que aún conoce la web.
        if let previous, previous.session == session, previous.sourceEnd == deadline {
            return previous
        }
        guard deadline > now else { return nil }
        return RestState(session: session, sourceEnd: deadline, end: deadline)
    }

    mutating func adjust(extend: Bool, now: Int64) {
        guard end > now else { end = 0; return }
        end = extend ? min(now + Self.maximum, end + 15_000) : 0
    }
}

extension Date {
    var milliseconds: Int64 { Int64((timeIntervalSince1970 * 1000).rounded()) }
    init(milliseconds: Int64) { self.init(timeIntervalSince1970: Double(milliseconds) / 1000) }
}

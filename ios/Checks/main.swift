import Foundation
let session = UUID(), now = Date().milliseconds
let deadline = now + 90_000
var rest = RestState.resolve(previous: nil, session: session, deadline: deadline, now: now)!
precondition(Date(milliseconds: rest.end).milliseconds == deadline)
precondition(RestState.resolve(previous: rest, session: session, deadline: 0, now: now) == nil)
precondition(RestState.resolve(previous: nil, session: session, deadline: now + 3_600_001, now: now) == nil)
rest.adjust(extend: true, now: now + 30_000)
precondition(rest.end == deadline + 15_000)
let saved = try JSONEncoder().encode(rest)
let loaded = try JSONDecoder().decode(RestState.self, from: saved)
precondition(RestState.resolve(previous: loaded, session: session, deadline: deadline, now: deadline + 1) == rest)
precondition(RestState.resolve(previous: rest, session: UUID(), deadline: deadline, now: now)?.end == deadline)
rest.adjust(extend: false, now: now + 35_000)
precondition(RestState.resolve(previous: rest, session: session, deadline: deadline, now: now)?.end == 0)
rest.adjust(extend: true, now: now + 45_000)
precondition(rest.end == 0)
precondition(RestState.resolve(previous: rest, session: session, deadline: deadline + 5000, now: now)?.end == deadline + 5000)
precondition(RestState.resolve(previous: nil, session: session, deadline: deadline, now: deadline) == nil)
print("Swift OK · fecha, límites, controles, reanudación y separación entre sesiones")

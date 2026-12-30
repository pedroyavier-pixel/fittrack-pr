import ActivityKit
import Foundation
import UIKit
import UserNotifications

@MainActor
final class RestController {
    static let shared = RestController()
    static let changed = Notification.Name("FitTrackRestChanged")
    private let center = UNUserNotificationCenter.current()
    private let defaults = UserDefaults.standard
    private let stateKey = "rest-v1"
    private let notificationID = "fittrack.rest"
    private let reminderIDs = (0..<48).map { "fittrack.reminder.\($0)" }
    private var cleanup: Task<Void, Never>?
    private typealias RestActivity = Activity<RestAttributes>
    private var state: RestState? {
        didSet { defaults.set(try? JSONEncoder().encode(state), forKey: stateKey) }
    }
    private var restAlerts: Bool {
        get { defaults.bool(forKey: "alertAfterRest") }
        set { defaults.set(newValue, forKey: "alertAfterRest") }
    }
    private var reminders: Bool {
        get { defaults.bool(forKey: "workoutReminders") }
        set { defaults.set(newValue, forKey: "workoutReminders") }
    }
    private init() {
        if let data = defaults.data(forKey: stateKey) {
            state = try? JSONDecoder().decode(RestState.self, from: data)
        }
    }

    func status() async -> [String: Any] {
        let permission = await center.notificationSettings().authorizationStatus
        let allowed = permission == .authorized || permission == .provisional
        return ["island": ActivityAuthorizationInfo().areActivitiesEnabled,
                "restAlerts": restAlerts && allowed, "reminders": reminders && allowed,
                "blocked": permission == .denied]
    }

    func authorize(rest: Bool, enabled: Bool) async {
        let granted: Bool
        if enabled {
            granted = (try? await center.requestAuthorization(options: [.alert, .sound])) == true
        } else { granted = false }
        if rest {
            restAlerts = granted
            scheduleFinish()
        } else {
            reminders = granted
            if !granted { clearReminders() }
        }
    }

    private func clearReminders() {
        center.removePendingNotificationRequests(withIdentifiers: reminderIDs)
        center.removeDeliveredNotifications(withIdentifiers: reminderIDs)
    }

    func plan(_ items: [[String: Any]]) {
        guard reminders, items.count <= reminderIDs.count else { return }
        center.removePendingNotificationRequests(withIdentifiers: reminderIDs)
        let titles = ["first": "¿Entrenamos hoy?", "second": "¿Tienes 12 minutos?",
                      "weekly": "Tu revisión semanal", "walk": "¿Te apetece caminar?"]
        for (id, item) in zip(reminderIDs, items) {
            guard let date = item["at"] as? Int64, let kind = item["kind"] as? String,
                  let title = titles[kind] else { continue }
            let interval = Date(milliseconds: date).timeIntervalSinceNow
            guard interval >= 1 && interval < 16 * 86400 else { continue }
            notify(id: id, interval: interval, title: title, body: "Abre FitTrack cuando puedas.", kind: kind)
        }
    }

    private func notify(id: String, interval: Double, title: String, body: String, kind: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.userInfo = ["kind": kind]
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
        center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger), withCompletionHandler: nil)
    }

    private func scheduleFinish() {
        center.removePendingNotificationRequests(withIdentifiers: [notificationID])
        guard restAlerts, let state, state.end > Date().milliseconds else { return }
        center.removeDeliveredNotifications(withIdentifiers: [notificationID])
        notify(id: notificationID, interval: max(1, Date(milliseconds: state.end).timeIntervalSinceNow),
               title: "Descanso terminado", body: "Continúa tu entrenamiento en FitTrack.", kind: "rest")
    }

    func reset() async {
        reminders = false
        restAlerts = false
        clearReminders()
        center.removeDeliveredNotifications(withIdentifiers: [notificationID])
        await stop()
    }

    func stop() async {
        state = nil
        cleanup?.cancel()
        center.removePendingNotificationRequests(withIdentifiers: [notificationID])
        for activity in RestActivity.activities { await activity.end(nil, dismissalPolicy: .immediate) }
    }

    func sync(session: UUID, end: Int64) async -> Int64 {
        let old = state
        guard let next = RestState.resolve(previous: old, session: session, deadline: end,
                                           now: Date().milliseconds) else {
            await stop()
            return end
        }
        state = next
        await render(next, refreshAlert: old != next, allowStart: true)
        return next.end
    }

    func adjust(key: String, extend: Bool) async {
        guard var current = state, current.session.uuidString == key,
              RestActivity.activities.contains(where: { $0.attributes.key == key }) else { return }
        current.adjust(extend: extend, now: Date().milliseconds)
        state = current
        await render(current, refreshAlert: true, allowStart: false)
        NotificationCenter.default.post(name: Self.changed, object: nil)
    }

    private func render(_ current: RestState, refreshAlert: Bool, allowStart: Bool) async {
        if refreshAlert { scheduleFinish() }
        cleanup?.cancel()
        let key = current.session.uuidString
        let end = Date(milliseconds: current.end)
        let remaining = end.timeIntervalSinceNow
        let active = RestActivity.activities.first { $0.attributes.key == key && remaining > 0 }
        for item in RestActivity.activities where item.id != active?.id {
            await item.end(nil, dismissalPolicy: .immediate)
        }
        guard remaining > 0, current == state else { return }
        // SwiftUI descuenta hasta la fecha incluso si iOS suspende la aplicación.
        // En ese caso staleDate permite mostrar "Listo" hasta la siguiente ejecución.
        cleanup = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(min(remaining, 3600) * 1_000_000_000))
            guard !Task.isCancelled, self?.state == current else { return }
            for item in RestActivity.activities where item.attributes.key == key {
                await item.end(nil, dismissalPolicy: .immediate)
            }
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled, Date() < end else { return }
        let start = active?.content.state.start ?? Date()
        let content = ActivityContent(state: RestAttributes.ContentState(start: min(start, end), end: end),
                                      staleDate: end)
        if let active {
            if active.content.state.end != end { await active.update(content) }
        } else if allowStart && UIApplication.shared.applicationState == .active {
            do {
                _ = try RestActivity.request(attributes: RestAttributes(key: key), content: content, pushType: nil)
            } catch {
                NotificationCenter.default.post(name: .init("FitTrackActivityUnavailable"), object: nil)
            }
        }
    }
}

import SwiftUI
import UserNotifications

@main
struct FitTrackApp: App {
    @UIApplicationDelegateAdaptor(FitTrackDelegate.self) var delegate
    var body: some Scene {
        WindowGroup {
            HomeScreen().preferredColorScheme(.dark)
                .ignoresSafeArea(.container, edges: .all)
                .onOpenURL { HomeController.receiveSignIn($0) }
        }
    }
}

final class FitTrackDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        if let kind = response.notification.request.content.userInfo["kind"] as? String {
            DispatchQueue.main.async {
                HomeController.pending = kind
                NotificationCenter.default.post(name: .init("FitTrackOpen"), object: nil)
            }
        }
        completionHandler()
    }
}

private struct HomeScreen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> HomeController { HomeController() }
    func updateUIViewController(_ controller: HomeController, context: Context) {}
}

import SwiftUI
import WebKit
import UserNotifications

@main
struct HappydayApp: App {
    var body: some Scene {
        WindowGroup {
            if let value = Bundle.main.object(forInfoDictionaryKey: "HAPPYDAY_URL") as? String,
               let url = URL(string: value), url.scheme == "https", url.host != nil {
                HappydayWebView(url: url).ignoresSafeArea(edges: .bottom)
            } else {
                VStack(spacing: 12) {
                    Text("Happyday").font(.largeTitle)
                    Text("Set the HAPPYDAY_URL repository variable to your HTTPS server URL before building.")
                        .multilineTextAlignment(.center)
                }.padding()
            }
        }
    }
}

struct HappydayWebView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator(host: url.host!) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(context.coordinator, name: "reminders")
        let view = WKWebView(frame: .zero, configuration: configuration)
        context.coordinator.webView = view
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        weak var webView: WKWebView?
        let host: String

        init(host: String) {
            self.host = host
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url, url.scheme == "https", url.host == host else {
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            webView.window?.rootViewController?.present(alert, animated: true)
        }

        func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                     defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping (String?) -> Void) {
            let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            alert.addTextField { $0.text = defaultText }
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(alert.textFields?.first?.text) })
            webView.window?.rootViewController?.present(alert, animated: true)
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any] else { return }
            let center = UNUserNotificationCenter.current()
            if body["remove"] as? Bool == true {
                center.removePendingNotificationRequests(withIdentifiers: (0...6).map { "happyday-\($0)" })
                return
            }
            guard let time = body["time"] as? String, let days = body["days"] as? [Int] else { return }
            let parts = time.split(separator: ":").compactMap { Int($0) }
            guard parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]),
                  !days.isEmpty, days.allSatisfy({ (0...6).contains($0) }) else { return }
            center.requestAuthorization(options: [.alert, .sound, .badge]) { [weak self] granted, _ in
                if granted {
                    center.removePendingNotificationRequests(withIdentifiers: (0...6).map { "happyday-\($0)" })
                    for day in days {
                        let content = UNMutableNotificationContent()
                        content.title = "A little reminder ✨"
                        content.body = "Your daily promises are waiting for you. You’ve got this!"
                        content.sound = .default
                        var date = DateComponents()
                        date.weekday = day + 1
                        date.hour = parts[0]
                        date.minute = parts[1]
                        let trigger = UNCalendarNotificationTrigger(dateMatching: date, repeats: true)
                        center.add(UNNotificationRequest(identifier: "happyday-\(day)", content: content, trigger: trigger))
                    }
                }
                DispatchQueue.main.async {
                    self?.webView?.evaluateJavaScript("nativeReminderResult(\(granted))")
                }
            }
        }
    }
}

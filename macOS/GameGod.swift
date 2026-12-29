import AppKit
import WebKit

@main
@MainActor
final class GameGod: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private let origin = URL(string: "http://127.0.0.1:42731/")!
    private let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 1280, height: 880),
        styleMask: [.titled, .closable, .resizable, .miniaturizable],
        backing: .buffered, defer: false)
    private let browser = WKWebView()
    private var server: Process?
    private func label(_ zh: String, _ en: String) -> String {
        Locale.preferredLanguages.first?.hasPrefix("zh") == true ? zh : en
    }

    static func main() {
        let app = NSApplication.shared
        let delegate = GameGod()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let icon = Bundle.main.url(forResource: "GameGod", withExtension: "icns") {
            NSApp.applicationIconImage = NSImage(contentsOf: icon)
        }
        let menu = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: label("关闭窗口", "Close Window"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        appMenu.addItem(withTitle: label("退出 GameGod", "Quit GameGod"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(withTitle: "GameGod", action: nil, keyEquivalent: "").submenu = appMenu
        let edit = NSMenu(title: label("编辑", "Edit"))
        for (name, key, action) in [(label("剪切", "Cut"), "x", "cut:"), (label("拷贝", "Copy"), "c", "copy:"), (label("粘贴", "Paste"), "v", "paste:"), (label("全选", "Select All"), "a", "selectAll:")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        menu.addItem(withTitle: label("编辑", "Edit"), action: nil, keyEquivalent: "").submenu = edit
        NSApp.mainMenu = menu
        window.title = "GameGod"
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 770, height: 570)
        window.isReleasedWhenClosed = false
        browser.navigationDelegate = self
        browser.underPageBackgroundColor = .windowBackgroundColor
        window.contentView = browser
        window.center()
        window.setFrameAutosaveName("GameGod")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        Task { await connect() }
    }

    private func ready() async -> Bool {
        let request = URLRequest(url: origin.appendingPathComponent("api/library"),
                                 cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2)
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let games = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
        else { return false }
        return games.contains { $0["trainer"] != nil }
    }

    private func connect() async {
        if await ready() {
            browser.load(URLRequest(url: origin))
            return
        }
        let root = Bundle.main.bundleURL.deletingLastPathComponent()
        let candidates = [root.appendingPathComponent("node").path, "/opt/homebrew/bin/node", "/usr/local/bin/node"]
        guard let node = candidates.first(where: FileManager.default.isExecutableFile(atPath:)) else {
            showError(label("找不到 Node.js，请安装 Node.js 22.14 或更高版本。", "Node.js 22.14 or later is required. Keep the bundled node executable beside the app."))
            return
        }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = [root.appendingPathComponent("server.mjs").path]
        process.currentDirectoryURL = root
        do {
            try process.run()
            server = process
            for _ in 0..<50 {
                try await Task.sleep(for: .milliseconds(150))
                if await ready() {
                    browser.load(URLRequest(url: origin))
                    return
                }
                if !process.isRunning { break }
            }
            showError(label("请检查 GameGod.app 同目录下的 server.mjs、web 文件夹及本机端口 42731。", "Check server.mjs, the web folder beside GameGod.app and port 42731."))
        } catch {
            showError(error.localizedDescription)
        }
    }

    private func showError(_ detail: String) {
        let alert = NSAlert()
        alert.messageText = label("GameGod 启动失败", "GameGod could not start")
        alert.informativeText = detail
        alert.runModal()
        NSApp.terminate(nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == "steam", url.host == "rungameid",
           action.navigationType == .linkActivated, UInt64(url.lastPathComponent) != nil {
            NSWorkspace.shared.open(url)
        }
        if url.scheme == "https", url.host == "steamcommunity.com",
           action.navigationType == .linkActivated, url.pathComponents.count == 3,
           url.pathComponents[1] == "achievements", UInt64(url.lastPathComponent) != nil {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(url == origin ? .allow : .cancel)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        if let server, server.isRunning { server.terminate() }
    }
}

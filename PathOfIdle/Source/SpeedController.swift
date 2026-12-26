import AppKit

@MainActor
final class SpeedController: NSObject, NSApplicationDelegate {
    private let home = Bundle.main.bundleURL.deletingLastPathComponent()
    private let titleLabel = NSTextField(labelWithString: "放置之路")
    private let statusLabel = NSTextField(labelWithString: "等待模组版连接")
    private let feedbackLabel = NSTextField(labelWithString: "速度只对当前运行的游戏生效。")
    private var buttons: [NSButton] = []
    private var launchButton: NSButton!
    private var window: NSWindow!
    private var timer: Timer?
    private var pending: String?
    private var sentAt: Date?

    private var control: URL { home.appendingPathComponent("Control", isDirectory: true) }

    func applicationDidFinishLaunching(_ notification: Notification) {
        titleLabel.font = .systemFont(ofSize: 26, weight: .semibold)
        statusLabel.font = .monospacedDigitSystemFont(ofSize: 15, weight: .regular)
        statusLabel.textColor = .secondaryLabelColor
        feedbackLabel.textColor = .secondaryLabelColor
        feedbackLabel.font = .systemFont(ofSize: 12)

        buttons = [1, 2, 4].map { speed in
            let button = NSButton(title: "\(speed)×", target: self, action: #selector(setSpeed(_:)))
            button.tag = speed
            return button
        }
        launchButton = NSButton(title: "启动模组版", target: self, action: #selector(launchGame))
        let row = NSStackView(views: buttons + [launchButton])
        row.orientation = .horizontal
        row.spacing = 10

        let stack = NSStackView(views: [titleLabel, statusLabel, row, feedbackLabel])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 414, height: 184),
                          styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "放置之路 · 速度面板"
        let content = window.contentView!
        content.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 23),
            stack.trailingAnchor.constraint(lessThanOrEqualTo: content.trailingAnchor, constant: -18),
            stack.centerYAnchor.constraint(equalTo: content.centerYAnchor)
        ])
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        timer = Timer.scheduledTimer(timeInterval: 0.35, target: self,
                                     selector: #selector(refresh), userInfo: nil, repeats: true)
        refresh()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    @objc private func refresh() {
        let state = control.appendingPathComponent("state.txt")
        let modified = (try? state.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate
        let lines = (try? String(contentsOf: state, encoding: .utf8))?.components(separatedBy: "\n")
        let recent = modified.map { Date().timeIntervalSince($0) < 4 } ?? false
        let speed = recent ? lines.flatMap { $0.count >= 2 ? Double($0[1]) : nil } : nil
        statusLabel.stringValue = speed.map { "当前速度 \($0.formatted())×" } ?? "等待模组版连接"
        buttons.forEach { $0.isEnabled = speed != nil }
        launchButton.isEnabled = speed == nil

        if let pending, let speed, lines?.first == pending {
            self.pending = nil
            sentAt = nil
            feedbackLabel.stringValue = "已应用 \(speed.formatted())×"
        } else if let sentAt, Date().timeIntervalSince(sentAt) > 3 {
            self.sentAt = nil
            pending = nil
            feedbackLabel.stringValue = "游戏还没确认这次修改。"
        }
    }

    @objc private func setSpeed(_ sender: NSButton) {
        let speed = sender.tag
        let request = UUID().uuidString
        do {
            try Data("\(request) \(speed)\n".utf8).write(
                to: control.appendingPathComponent("request.txt"), options: .atomic)
            pending = request
            sentAt = Date()
            feedbackLabel.stringValue = "正在应用 \(speed)×"
        } catch {
            feedbackLabel.stringValue = "无法写入控制指令。"
        }
    }

    @objc private func launchGame() {
        let launcher = home.appendingPathComponent("启动放置之路模组版.command")
        feedbackLabel.stringValue = NSWorkspace.shared.open(launcher) ? "正在启动游戏。" : "无法打开启动器。"
    }
}

@main
struct SpeedApp {
    @MainActor static func main() {
        let application = NSApplication.shared
        let controller = SpeedController()
        application.setActivationPolicy(.regular)
        application.delegate = controller
        withExtendedLifetime(controller) { application.run() }
    }
}

import AppKit

struct EditorOption: Decodable { let value: String; let label: String }
struct EditorField: Decodable { let id: String; let label: String; let defaultValue: String; let options: [EditorOption] }
struct EditorAction: Decodable { let id: String; let label: String; let fields: [EditorField] }
struct EditorRow: Decodable { let id: String; let title: String; let detail: String; let value: String; let actions: [EditorAction] }
struct EditorReply: Decodable { let id: String; let ok: Bool; let message: String; let token: String; let rows: [EditorRow]? }
struct EditorRequest: Encodable {
    let id: String
    let operation: String
    let category: String
    var row = ""
    var action = ""
    var token = ""
    var values: [String: String] = [:]
}

@MainActor
final class EditorController: NSObject, NSApplicationDelegate, NSTableViewDataSource, NSTableViewDelegate, NSSearchFieldDelegate {
    private let home = Bundle.main.bundleURL.deletingLastPathComponent()
    private var channel: URL { home.appendingPathComponent("Control/Editor", isDirectory: true) }
    private let categories = [
        ("货币", "currency"), ("背包", "inventory"), ("物品库", "items"), ("已有装备", "gear"),
        ("装备库", "equipment"), ("角色与天赋", "heroes"), ("崇拜者与魔偶", "lord"), ("玩法倍率", "play")
    ]
    private let table = NSTableView()
    private let category = NSPopUpButton(frame: .zero, pullsDown: false)
    private let search = NSSearchField()
    private let action = NSPopUpButton(frame: .zero, pullsDown: false)
    private let form = NSStackView()
    private let detail = NSTextField(wrappingLabelWithString: "选择一项以查看操作。")
    private let status = NSTextField(labelWithString: "等待模组版连接")
    private let message = NSTextField(wrappingLabelWithString: "")
    private var launch: NSButton!
    private var refreshButton: NSButton!
    private var applyButton: NSButton!
    private var window: NSWindow!
    private var timer: Timer?
    private var connected = false
    private var allRows: [EditorRow] = []
    private var rows: [EditorRow] = []
    private var entries: [(EditorField, NSControl)] = []
    private var token = ""
    private var pending: EditorRequest?
    private var sentAt = Date.distantPast

    func applicationDidFinishLaunching(_ notification: Notification) {
        category.addItems(withTitles: categories.map(\.0))
        category.target = self
        category.action = #selector(changeCategory)
        search.placeholderString = "搜索名称、分类或 ID"
        search.delegate = self
        refreshButton = NSButton(title: "刷新", target: self, action: #selector(refresh))
        launch = NSButton(title: "启动模组版", target: self, action: #selector(launchGame))
        let toolbar = NSStackView(views: [category, search, refreshButton, launch])
        toolbar.spacing = 8
        search.setContentHuggingPriority(.defaultLow, for: .horizontal)
        search.widthAnchor.constraint(greaterThanOrEqualToConstant: 160).isActive = true

        let columns: [(String, String, CGFloat)] = [("title", "名称", 214), ("detail", "说明", 215), ("value", "当前值", 105)]
        for (key, title, width) in columns {
            let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier(key))
            column.title = title
            column.width = width
            column.minWidth = 75
            table.addTableColumn(column)
        }
        table.rowHeight = 29
        table.usesAlternatingRowBackgroundColors = true
        table.allowsMultipleSelection = false
        table.dataSource = self
        table.delegate = self
        let scroll = NSScrollView()
        scroll.documentView = table
        scroll.hasVerticalScroller = true
        scroll.hasHorizontalScroller = true
        scroll.borderType = .bezelBorder
        scroll.widthAnchor.constraint(greaterThanOrEqualToConstant: 450).isActive = true
        scroll.heightAnchor.constraint(greaterThanOrEqualToConstant: 405).isActive = true

        action.target = self
        action.action = #selector(showFields)
        applyButton = NSButton(title: "应用", target: self, action: #selector(apply))
        applyButton.bezelStyle = .rounded
        form.orientation = .vertical
        form.alignment = .leading
        form.spacing = 9
        detail.font = .systemFont(ofSize: 16, weight: .semibold)
        detail.maximumNumberOfLines = 4
        let inspector = NSStackView(views: [detail, action, form, applyButton])
        inspector.orientation = .vertical
        inspector.alignment = .leading
        inspector.spacing = 12
        inspector.widthAnchor.constraint(equalToConstant: 248).isActive = true
        detail.widthAnchor.constraint(lessThanOrEqualToConstant: 240).isActive = true
        action.widthAnchor.constraint(lessThanOrEqualToConstant: 240).isActive = true

        let body = NSStackView(views: [scroll, inspector])
        body.alignment = .top
        body.spacing = 18
        status.font = .systemFont(ofSize: 13, weight: .semibold)
        message.textColor = .secondaryLabelColor
        message.maximumNumberOfLines = 2
        let layout = NSStackView(views: [toolbar, status, body, message])
        layout.orientation = .vertical
        layout.alignment = .leading
        layout.spacing = 12
        layout.translatesAutoresizingMaskIntoConstraints = false

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 886, height: 566),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "放置之路 · 综合修改面板"
        window.minSize = NSSize(width: 790, height: 540)
        let content = window.contentView!
        content.addSubview(layout)
        NSLayoutConstraint.activate([
            layout.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 20),
            layout.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -20),
            layout.topAnchor.constraint(equalTo: content.topAnchor, constant: 19),
            layout.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -19),
            toolbar.widthAnchor.constraint(equalTo: layout.widthAnchor),
            body.widthAnchor.constraint(equalTo: layout.widthAnchor),
            message.widthAnchor.constraint(lessThanOrEqualTo: layout.widthAnchor)
        ])
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        timer = Timer.scheduledTimer(timeInterval: 0.32, target: self, selector: #selector(poll), userInfo: nil, repeats: true)
        updateControls()
        poll()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func numberOfRows(in tableView: NSTableView) -> Int { rows.count }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row index: Int) -> NSView? {
        guard rows.indices.contains(index), let key = column?.identifier.rawValue else { return nil }
        let row = rows[index]
        let label = NSTextField(labelWithString: key == "title" ? row.title : key == "detail" ? row.detail : row.value)
        label.lineBreakMode = .byTruncatingTail
        label.textColor = key == "detail" ? .secondaryLabelColor : .labelColor
        return label
    }

    func tableViewSelectionDidChange(_ notification: Notification) { showSelection() }
    func controlTextDidChange(_ notification: Notification) { filterRows(preserve: currentRow?.id) }
    private var currentRow: EditorRow? { rows.indices.contains(table.selectedRow) ? rows[table.selectedRow] : nil }
    private var chosenCategory: String { categories[max(0, category.indexOfSelectedItem)].1 }
    private var selectedAction: EditorAction? {
        guard let row = currentRow, (0..<row.actions.count).contains(action.indexOfSelectedItem) else { return nil }
        return row.actions[action.indexOfSelectedItem]
    }

    @objc private func launchGame() {
        let launcher = home.appendingPathComponent("启动放置之路模组版.command")
        message.stringValue = NSWorkspace.shared.open(launcher) ? "正在启动模组版。若普通版已打开，请先退出。" : "无法打开启动器。"
    }

    @objc private func changeCategory() {
        token = ""
        search.stringValue = ""
        allRows = []
        filterRows(preserve: nil)
        refresh()
    }

    @objc private func refresh() {
        guard connected, pending == nil else { return }
        send(EditorRequest(id: UUID().uuidString, operation: "list", category: chosenCategory))
    }

    @objc private func poll() {
        let heartbeat = channel.appendingPathComponent("online.json")
        let written = (try? heartbeat.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate
        let live = written.map { Date().timeIntervalSince($0) < 4 } ?? false
        if live != connected {
            connected = live
            if live {
                status.stringValue = "已连接《放置之路》模组版"
                refresh()
            } else {
                status.stringValue = "等待模组版连接"
                token = ""
                pending = nil
                message.stringValue = "如果游戏已打开，请从本面板的启动器重开。"
            }
            updateControls()
        }
        guard let request = pending else { return }
        let file = channel.appendingPathComponent("response.json")
        if let data = try? Data(contentsOf: file), let reply = try? JSONDecoder().decode(EditorReply.self, from: data), reply.id == request.id {
            pending = nil
            if request.category == chosenCategory {
                if reply.ok {
                    token = reply.token
                    let selection = currentRow?.id ?? (request.row.isEmpty ? nil : request.row)
                    if let updatedRows = reply.rows {
                        allRows = updatedRows
                        filterRows(preserve: selection)
                    }
                } else if request.operation == "list" {
                    token = ""
                    allRows = []
                    filterRows(preserve: nil)
                }
                message.stringValue = reply.message
            }
            updateControls()
        } else if Date().timeIntervalSince(sentAt) > 12 {
            pending = nil
            message.stringValue = "游戏没有返回结果，请刷新。"
            updateControls()
        }
    }

    private func send(_ request: EditorRequest) {
        do {
            try FileManager.default.createDirectory(at: channel, withIntermediateDirectories: true)
            try JSONEncoder().encode(request).write(to: channel.appendingPathComponent("request.json"), options: .atomic)
            pending = request
            sentAt = Date()
            message.stringValue = request.operation == "list" ? "正在读取游戏数据…" : "正在应用…"
        } catch {
            message.stringValue = "无法将指令传给游戏。"
        }
        updateControls()
    }

    private func filterRows(preserve: String?) {
        let query = search.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        rows = query.isEmpty ? allRows : allRows.filter { row in
            [row.title, row.detail, row.value].contains { $0.localizedCaseInsensitiveContains(query) }
        }
        table.reloadData()
        if let preserve, let index = rows.firstIndex(where: { $0.id == preserve }) {
            table.selectRowIndexes(IndexSet(integer: index), byExtendingSelection: false)
        } else {
            table.deselectAll(nil)
        }
        showSelection()
    }

    private func showSelection() {
        action.removeAllItems()
        if let row = currentRow {
            detail.stringValue = row.title
            action.addItems(withTitles: row.actions.map(\.label))
        } else {
            detail.stringValue = "选择一项以查看操作。"
        }
        showFields()
    }

    @objc private func showFields() {
        for child in form.arrangedSubviews { form.removeArrangedSubview(child); child.removeFromSuperview() }
        entries.removeAll()
        if let selectedAction {
            for field in selectedAction.fields {
                let label = NSTextField(labelWithString: field.label)
                let input: NSControl
                if field.options.isEmpty {
                    input = NSTextField(string: field.defaultValue)
                } else {
                    let list = NSPopUpButton(frame: .zero, pullsDown: false)
                    list.addItems(withTitles: field.options.map(\.label))
                    if let index = field.options.firstIndex(where: { $0.value == field.defaultValue }) { list.selectItem(at: index) }
                    input = list
                }
                form.addArrangedSubview(label)
                form.addArrangedSubview(input)
                input.widthAnchor.constraint(equalToConstant: 224).isActive = true
                entries.append((field, input))
            }
        }
        updateControls()
    }

    @objc private func apply() {
        guard connected, pending == nil, !token.isEmpty, let row = currentRow, let selectedAction else { return }
        let values = Dictionary(uniqueKeysWithValues: entries.map { field, control in
            if let list = control as? NSPopUpButton, field.options.indices.contains(list.indexOfSelectedItem) {
                return (field.id, field.options[list.indexOfSelectedItem].value)
            }
            return (field.id, control.stringValue)
        })
        let request = EditorRequest(id: UUID().uuidString, operation: "apply", category: chosenCategory,
                                    row: row.id, action: selectedAction.id, token: token, values: values)
        guard chosenCategory != "play" else { send(request); return }
        let alert = NSAlert()
        alert.messageText = selectedAction.label
        alert.informativeText = "将对当前游戏存档的「\(row.title)」执行此操作。"
        alert.addButton(withTitle: "确认修改")
        alert.addButton(withTitle: "取消")
        alert.beginSheetModal(for: window) { [weak self] response in
            if response == .alertFirstButtonReturn, let self, self.connected, self.pending == nil { self.send(request) }
        }
    }

    private func updateControls() {
        category.isEnabled = pending == nil
        refreshButton.isEnabled = connected && pending == nil
        launch.isEnabled = !connected
        action.isEnabled = currentRow != nil && pending == nil
        applyButton.isEnabled = connected && pending == nil && !token.isEmpty && selectedAction != nil
    }
}

@main
struct EditorApp {
    @MainActor static func main() {
        let application = NSApplication.shared
        let controller = EditorController()
        application.setActivationPolicy(.regular)
        application.delegate = controller
        withExtendedLifetime(controller) { application.run() }
    }
}

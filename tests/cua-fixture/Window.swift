import AppKit
import Foundation

// Test-only window. It never reads any other app. The driver must enter the
// synthetic value using the approved window's normal accessibility interface.
final class Fixture: NSObject, NSApplicationDelegate, NSWindowDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 570, height: 310),
                          styleMask: [.titled, .closable], backing: .buffered, defer: false)
    let status = NSTextField(labelWithString: "仅测试此窗口 · 不使用屏幕录制")
    let hint = NSTextField(labelWithString: "尚未开始")
    let field = NSTextField()
    let start = NSButton(title: "开始合成输入", target: nil, action: nil)
    let check = NSButton(title: "核对输入", target: nil, action: nil)
    let delay = NSButton(title: "准备急停验收", target: nil, action: nil)
    let halt = NSButton(title: "紧急停止", target: nil, action: nil)
    let finish = NSButton(title: "结束测试", target: nil, action: nil)
    var process = Process()
    var inbound = Pipe(), outbound = Pipe()
    var marker = ""
    var buffer = Data()
    var submitted = false

    func update(_ state: String) {
        status.stringValue = state
    }

    func send(_ action: String) {
        guard process.isRunning else { update("验收进程未连接"); return }
        let value = field.stringValue == "BotGo-" + marker
        let report: [String: Any] = ["action": action, "window": String(window.windowNumber),
            "title": window.title, "visible": window.isVisible, "marker": marker, "matched": value,
            "empty": field.stringValue.isEmpty]
        guard var data = try? JSONSerialization.data(withJSONObject: report) else { return }
        data.append(10)
        try? inbound.fileHandleForWriting.write(contentsOf: data)
    }

    @objc func beginProbe(_ sender: NSButton) {
        field.stringValue = ""
        marker = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        field.setAccessibilityLabel("BotGoProbe-" + marker)
        submitted = false
        start.isEnabled = false
        check.isEnabled = false
        delay.isEnabled = false
        halt.isEnabled = true
        field.isEditable = true
        update("等待窗口校验")
        send(sender === start ? "begin" : "delay")
    }

    @objc func verifyValue() {
        if !submitted && field.stringValue == "BotGo-" + marker {
            submitted = true
            check.isEnabled = false
            send("verify")
        } else { update("输入内容不匹配，未交给验收程序") }
    }

    @objc func stopNow() {
        halt.isEnabled = false
        check.isEnabled = false
        field.isEditable = false
        update("已按下急停")
        send("stop")
    }

    @objc func done() { window.close() }
    func windowWillClose(_ notification: Notification) {
        try? inbound.fileHandleForWriting.close()
        NSApp.terminate(nil)
    }

    func processEvents(_ data: Data) {
        buffer.append(data)
        while let i = buffer.firstIndex(of: 10) {
            let line = String(decoding: buffer[..<i], as: UTF8.self)
            buffer.removeSubrange(...i)
            switch line {
            case "ready":
                start.isEnabled = true
                update("仅测试此窗口 · 验收进程已就绪")
            case "write":
                hint.stringValue = "BotGo-" + marker
                check.isEnabled = true
                update("等待输入上面的合成标记")
            case "verified":
                delay.isEnabled = true
                halt.isEnabled = false
                field.isEditable = false
                update("第一次输入已核实 · 1 次")
            case "waiting":
                hint.stringValue = "有一项读取尚未返回，请点击紧急停止"
                update("正在等待 · 未发出第二次输入")
            case "stopped":
                hint.stringValue = "急停成功 · 已拒绝迟到回调"
                update("写入 1 次 · 停止后写入 0 次")
            default:
                update("测试已中止，未发送后续输入")
            }
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        window.title = "BotGo · 接管验收（合成）"
        window.delegate = self
        window.isReleasedWhenClosed = false
        guard let view = window.contentView else { return }
        let name = NSTextField(labelWithString: "BotGo   /   桌面接管验收")
        name.font = .systemFont(ofSize: 21, weight: .semibold)
        name.frame = NSRect(x: 23, y: 256, width: 529, height: 34)
        hint.font = .monospacedSystemFont(ofSize: 15, weight: .regular)
        hint.frame = NSRect(x: 23, y: 203, width: 529, height: 30)
        field.frame = NSRect(x: 24, y: 167, width: 523, height: 31)
        field.isEditable = false
        field.placeholderString = "只接收合成标记"
        status.frame = NSRect(x: 23, y: 115, width: 527, height: 26)
        [name, hint, field, status].forEach(view.addSubview)
        let buttons: [(NSButton, CGFloat, CGFloat, Selector)] = [
            (start, 18, 126, #selector(beginProbe(_:))),
            (check, 148, 98, #selector(verifyValue)),
            (delay, 250, 134, #selector(beginProbe(_:))),
            (halt, 395, 151, #selector(stopNow)),
            (finish, 18, 108, #selector(done))]
        for (button, x, w, handler) in buttons {
            button.target = self
            button.action = handler
            button.frame = NSRect(x: x, y: button === finish ? 17 : 68, width: w, height: 34)
            button.isEnabled = button === finish
            view.addSubview(button)
        }
        halt.contentTintColor = .systemRed
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        let bundle = Bundle.main
        guard let conf = bundle.url(forResource: "fixture", withExtension: "json"),
              let raw = try? Data(contentsOf: conf),
              let spec = try? JSONDecoder().decode([String: String].self, from: raw),
              let node = spec["node"], let script = spec["script"] else { return }
        let folder = bundle.bundleURL.deletingLastPathComponent()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = [script, folder.path]
        process.environment = ["LANG": "en_US.UTF-8", "HOME": folder.path, "TMPDIR": folder.path]
        process.currentDirectoryURL = folder
        process.standardInput = inbound
        process.standardOutput = outbound
        process.standardError = FileHandle.nullDevice
        outbound.fileHandleForReading.readabilityHandler = { handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            DispatchQueue.main.async { self.processEvents(data) }
        }
        do { try process.run() } catch { update("只读验证程序无法启动") }
        Timer.scheduledTimer(withTimeInterval: 720, repeats: false) { _ in self.done() }
    }
}

let app = NSApplication.shared
let delegate = Fixture()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()


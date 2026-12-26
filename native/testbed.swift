// Controlled test window. Lines on stdin, JSON on stdout. Only its own fields are reported.
import AppKit
import WebKit
setvbuf(stdout, nil, _IOLBF, 0)
func out(_ o: [String: Any]) { print(String(data: try! JSONSerialization.data(withJSONObject: o), encoding: .utf8)!) }
final class Chat: NSTextView {
    override func keyDown(with e: NSEvent) {
        if e.keyCode == 36, identifier?.rawValue == "chat" { out(["submitted": string]); string = ""; return }
        super.keyDown(with: e)
    }
}
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let win = NSWindow(contentRect: NSRect(x: 200, y: 200, width: 460, height: 340), styleMask: [.titled], backing: .buffered, defer: false)
win.title = "NT9 受控测试窗口（几秒后自动关闭）"
let root = NSView(frame: win.contentView!.bounds); win.contentView = root
func text(_ y: CGFloat, _ id: String) -> Chat {
    let v = Chat(frame: NSRect(x: 10, y: y, width: 440, height: 60)); v.identifier = .init(id); v.isRichText = false
    for off in [\NSTextView.isAutomaticQuoteSubstitutionEnabled, \.isAutomaticDashSubstitutionEnabled, \.isAutomaticTextReplacementEnabled, \.isAutomaticSpellingCorrectionEnabled] { v[keyPath: off] = false }
    root.addSubview(v); return v
}
let chat = text(270, "chat"), note = text(200, "note")
let field = NSTextField(frame: NSRect(x: 10, y: 165, width: 440, height: 24)); field.placeholderString = "输入消息"; root.addSubview(field)
let secret = NSSecureTextField(frame: NSRect(x: 10, y: 130, width: 440, height: 24)); root.addSubview(secret)
let button = NSButton(title: "允许", target: nil, action: nil); button.frame = NSRect(x: 10, y: 95, width: 80, height: 28); root.addSubview(button)
let web = WKWebView(frame: NSRect(x: 10, y: 10, width: 440, height: 80)); root.addSubview(web)
web.loadHTMLString("<textarea id=t style='width:95%;height:50px'></textarea>", baseURL: nil)
var keys: [String] = []
NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .keyUp, .flagsChanged]) { e in
    keys.append((e.type == .keyDown ? "down" : e.type == .keyUp ? "up" : "flags") + ":\(e.keyCode)"); return e
}
func handle(_ line: String) {
    let p = line.split(separator: "|", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
    let named: [String: NSTextView] = ["chat": chat, "note": note]
    switch p[0] {
    case "front": NSApp.activate(ignoringOtherApps: true); win.makeKeyAndOrderFront(nil); out(["ok": 1])
    case "focus":
        let v: NSView = ["chat": chat, "note": note, "field": field, "secret": secret, "web": web][p[1]] ?? button
        if p[1] == "button" { win.makeFirstResponder(nil) } else { win.makeFirstResponder(v) }
        if p[1] == "web" { web.evaluateJavaScript("t.value=\(String(data: try! JSONEncoder().encode(p.count > 2 ? p[2] : ""), encoding: .utf8)!);t.focus();t.selectionStart=t.selectionEnd=t.value.length;1") { _, _ in out(["ok": 1]) }; return }
        if p.count > 2 { if let t = named[p[1]] { t.string = p[2]; t.setSelectedRange(NSRange(location: (p[2] as NSString).length, length: 0)) } else if p[1] == "field" { field.stringValue = p[2]; field.currentEditor()?.selectedRange = NSRange(location: (p[2] as NSString).length, length: 0) } }
        out(["ok": 1])
    case "get":
        if p[1] == "web" { web.evaluateJavaScript("t.value") { r, _ in out(["text": r as? String ?? ""]) } }
        else { out(["text": named[p[1]]?.string ?? (p[1] == "field" ? field.stringValue : String(repeating: "*", count: secret.stringValue.count))]) }
    case "keys": out(["keys": keys]); keys = []
    default: exit(0)
    }
}
Thread.detachNewThread { while let l = readLine() { DispatchQueue.main.async { handle(l) } }; exit(0) }
DispatchQueue.main.asyncAfter(deadline: .now() + 90) { exit(0) } // never lingers
app.finishLaunching(); out(["pid": Int(getpid())]); app.run()

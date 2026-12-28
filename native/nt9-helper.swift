// NT9 helper: JSON lines on stdin, JSON lines on stdout. Only system frameworks.
// It never writes field contents, clipboard contents or window titles to stdout.
//   --dry-run        run every check, then refuse before the first side effect
//   --sim-spaces     tests: desktops and their shortcuts come from the "sim" command, no key is sent
//   --only-pid <n>   tests: deliver events to that process only, and only while it is frontmost
import AppKit
import ApplicationServices
import Carbon
import CoreImage

setvbuf(stdout, nil, _IOLBF, 0)
let argv = CommandLine.arguments
let dryRun = argv.contains("--dry-run")
let onlyPid: pid_t? = argv.firstIndex(of: "--only-pid").flatMap { $0 + 1 < argv.count ? pid_t(argv[$0 + 1]) : nil }

typealias Obj = [String: Any]
func emit(_ o: Obj) {
    if let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) { print(s) }
}
func done(_ id: Int, _ status: String, _ reason: String? = nil, _ detail: Obj? = nil) {
    var o: Obj = ["id": id, "final": true, "status": status]
    if let reason { o["reason"] = reason }
    if let detail { o["detail"] = detail }
    emit(o)
}
func dispatched(_ id: Int) { emit(["id": id, "status": "dispatched"]) }

/// Bounded wait. Stops as soon as `cond` holds or `ms` has passed.
func wait(_ ms: Double, every: Double = 12, _ cond: @escaping () -> Bool, _ then: @escaping (Bool) -> Void) {
    if cond() { return then(true) }
    let end = Date().addingTimeInterval(ms / 1000)
    Timer.scheduledTimer(withTimeInterval: every / 1000, repeats: true) { t in
        if cond() { t.invalidate(); then(true) } else if Date() >= end { t.invalidate(); then(false) }
    }
}

// MARK: lock state

var locked = ((CGSessionCopyCurrentDictionary() as? Obj)?["CGSSessionScreenIsLocked"] as? Bool) ?? false
let dnc = DistributedNotificationCenter.default()
dnc.addObserver(forName: .init("com.apple.screenIsLocked"), object: nil, queue: .main) { _ in locked = true; remotePointer?.hide(); releaseHeld(); emit(["event": "lock"]) }
dnc.addObserver(forName: .init("com.apple.screenIsUnlocked"), object: nil, queue: .main) { _ in locked = false; emit(["event": "lock"]) }

// MARK: event output

let source = CGEventSource(stateID: .hidSystemState)
var frontPid: pid_t? { NSWorkspace.shared.frontmostApplication?.processIdentifier }
var frontBundle: String? { NSWorkspace.shared.frontmostApplication?.bundleIdentifier }

func post(_ e: CGEvent?, toPid pid: pid_t? = nil) {
    guard let e else { return }
    if let only = onlyPid { if frontPid == only { e.postToPid(only) }; return }
    if let pid { e.postToPid(pid) } else { e.post(tap: .cghidEventTap) }
}
let modifierKeys: [CGKeyCode: CGEventFlags] = [63: .maskSecondaryFn, 55: .maskCommand, 54: .maskCommand, 58: .maskAlternate, 61: .maskAlternate, 59: .maskControl, 62: .maskControl, 56: .maskShift, 60: .maskShift]
func key(_ code: CGKeyCode, _ flags: CGEventFlags = [], down: Bool, toPid pid: pid_t? = nil) {
    let e = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down)
    if let own = modifierKeys[code] {
        // IOLLEvent.h: NX_DEVICERALTKEYMASK and NX_DEVICERCMDKEYMASK.
        let side = CGEventFlags(rawValue: code == 61 ? 0x40 : code == 54 ? 0x10 : 0)
        e?.type = .flagsChanged
        e?.flags = down ? flags.union(own).union(side) : flags
    } else { e?.flags = flags }
    post(e, toPid: pid)
}
func tapKey(_ code: CGKeyCode, _ flags: CGEventFlags = [], toPid pid: pid_t? = nil) {
    key(code, flags, down: true, toPid: pid); key(code, flags, down: false, toPid: pid)
}
func typeText(_ s: String, toPid pid: pid_t) {
    var chunk: [UniChar] = []
    func flush() {
        guard !chunk.isEmpty else { return }
        for down in [true, false] {
            let e = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: down)
            e?.flags = []; e?.keyboardSetUnicodeString(stringLength: chunk.count, unicodeString: chunk)
            post(e, toPid: pid)
        }
        chunk = []
    }
    for ch in s { let u = Array(String(ch).utf16); if chunk.count + u.count > 18 { flush() }; chunk += u }
    flush()
}

/// Common refusals for anything that sends input. Returns a reason, or nil when allowed.
func refuse(ax: Bool = false, secureOk: Bool = false) -> String? {
    if locked { return "screen_locked" }
    if ax && !AXIsProcessTrusted() { return "no_accessibility" }
    if !CGPreflightPostEventAccess() { return "no_post_access" }
    if !secureOk && IsSecureEventInputEnabled() { return "secure_input" }
    if let only = onlyPid, frontPid != only { return "target_changed" }
    return nil
}

// MARK: hotkeys

let keyCodes: [String: CGKeyCode] = {
    var m: [String: CGKeyCode] = ["space": 49, "return": 36, "enter": 36, "tab": 48, "escape": 53, "esc": 53, "delete": 51, "left": 123, "right": 124, "down": 125, "up": 126, "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "-": 27, "=": 24, "[": 33, "]": 30, ";": 41, "'": 39, ",": 43, ".": 47, "/": 44, "\\": 42, "`": 50,
        "[":33, "]":30, "fn": 63, "rightcmd": 54, "leftcmd": 55, "rightalt": 61, "leftalt": 58, "rightctrl": 62, "leftctrl": 59]
    for (i, c) in "asdfhgzxcv".enumerated() { m[String(c)] = CGKeyCode(i) }
    for (c, k) in ["b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17, "1": 18, "2": 19, "3": 20, "4": 21, "6": 22, "5": 23, "9": 25, "7": 26, "8": 28, "0": 29, "o": 31, "u": 32, "i": 34, "p": 35, "l": 37, "j": 38, "k": 40, "n": 45, "m": 46] { m[c] = CGKeyCode(k) }
    for (i, k) in [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111, 105, 107, 113, 106, 64, 79, 80, 90].enumerated() { m["f\(i + 1)"] = CGKeyCode(k) }
    return m
}()
func parseHotkey(_ s: String) -> (CGKeyCode, CGEventFlags)? {
    var flags: CGEventFlags = []
    let parts = s.lowercased().split(separator: "+").map { $0.trimmingCharacters(in: .whitespaces) }
    guard let last = parts.last, let code = keyCodes[last] else { return nil }
    for p in parts.dropLast() {
        switch p {
        case "cmd", "command": flags.insert(.maskCommand)
        case "ctrl", "control": flags.insert(.maskControl)
        case "alt", "opt", "option": flags.insert(.maskAlternate)
        case "shift": flags.insert(.maskShift)
        case "fn": flags.insert(.maskSecondaryFn)
        default: return nil
        }
    }
    return (code, flags)
}
var held: (CGKeyCode, CGEventFlags)?
var heldTimer: Timer?
func releaseHeld() {
    endDrag()
    heldTimer?.invalidate(); heldTimer = nil
    if let (c, f) = held { held = nil; key(c, f, down: false) }
}

// MARK: spaces (read-only private query; switching uses the user's own system shortcuts)

typealias ConnFn = @convention(c) () -> Int32
typealias SpacesFn = @convention(c) (Int32) -> Unmanaged<CFArray>?
typealias MenuBarFn = @convention(c) (Int32) -> Unmanaged<CFString>?
let sky = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_LAZY)
let connFn = dlsym(sky, "CGSMainConnectionID").map { unsafeBitCast($0, to: ConnFn.self) }
let spacesFn = dlsym(sky, "CGSCopyManagedDisplaySpaces").map { unsafeBitCast($0, to: SpacesFn.self) }
let menuBarFn = dlsym(sky, "CGSCopyActiveMenuBarDisplayIdentifier").map { unsafeBitCast($0, to: MenuBarFn.self) }

/// Test double for the desktop list. Shortcut n goes to desktop n; 79 and 81 step left and right.
var sim: (ids: [Int], current: Int?, keys: Set<Int>)? = argv.contains("--sim-spaces") ? ([], nil, []) : nil
func simPress(_ n: Int) {
    guard var s = sim, let i = s.ids.firstIndex(of: s.current ?? -1) ?? s.ids.indices.first else { return }
    let to = n == 79 ? i - 1 : n == 81 ? i + 1 : n - 118
    if s.ids.indices.contains(to) { s.current = s.ids[to]; sim = s }
}

/// Desktop ids in system numbering order, and the active one (nil when unsure or in a full-screen space).
func readSpaces() -> (ids: [Int], current: Int?)? {
    if let sim { return sim.ids.isEmpty ? nil : (sim.ids, sim.current.flatMap { sim.ids.contains($0) ? $0 : nil }) }
    guard let connFn, let spacesFn, let displays = spacesFn(connFn())?.takeRetainedValue() as? [Obj], !displays.isEmpty else { return nil }
    var ids: [Int] = []
    for d in displays { for s in d["Spaces"] as? [Obj] ?? [] where (s["type"] as? Int) == 0 { if let i = s["ManagedSpaceID"] as? Int { ids.append(i) } } }
    guard !ids.isEmpty else { return nil }
    var active = displays.count == 1 ? displays[0] : nil
    if active == nil, let menuBarFn, let uuid = menuBarFn(connFn())?.takeRetainedValue() as String? { active = displays.first { ($0["Display Identifier"] as? String) == uuid } }
    let cur = (active?["Current Space"] as? Obj)?["ManagedSpaceID"] as? Int
    return (ids, cur.flatMap { ids.contains($0) ? $0 : nil })
}
func symbolicHotkey(_ n: Int) -> (CGKeyCode, CGEventFlags)? {
    if let sim { return sim.keys.contains(n) ? (CGKeyCode(n), []) : nil }
    let dom = "com.apple.symbolichotkeys" as CFString
    CFPreferencesAppSynchronize(dom)
    guard let all = CFPreferencesCopyAppValue("AppleSymbolicHotKeys" as CFString, dom) as? Obj, let e = all["\(n)"] as? Obj,
          (e["enabled"] as? Int ?? 0) == 1, let p = (e["value"] as? Obj)?["parameters"] as? [Int], p.count == 3, p[1] != 65535 else { return nil }
    return (CGKeyCode(p[1]), CGEventFlags(rawValue: UInt64(p[2])))
}
/// Desktops by real id, most recent first. Every change counts, whoever made it, so renumbering does not matter.
var history: [Int] = []
func noteSpace() {
    guard let c = readSpaces()?.current, c != history.first else { return }
    history.removeAll { $0 == c }; history.insert(c, at: 0); if history.count > 32 { history.removeLast() }
}
noteSpace()
NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) { _ in noteSpace(); emit(["event": "space"]) }
/// macOS does not announce added, removed or reordered desktops, nor edited shortcuts. Compare with what was last reported.
func layout() -> [Int] { (readSpaces()?.ids ?? []) + [-1] + ((118...126).map { $0 } + [79, 81]).filter { symbolicHotkey($0) != nil } }
var reported: [Int] = []
func recheck() { if layout() != reported { reported = layout(); emit(["event": "space"]) } }
/// The most recent other desktop that still exists. From a full-screen space that is the desktop left last.
func previousDesktop(_ s: (ids: [Int], current: Int?)) -> Int? { history.first { s.ids.contains($0) && $0 != s.current } }

func gotoDesktop(_ id: Int, _ n: Int) {
    noteSpace(); recheck()
    let s = readSpaces()
    if let s, n > s.ids.count { return done(id, "rejected", "no_space") }
    if let s, s.current == s.ids[n - 1] { return done(id, "confirmed") }
    guard let (c, f) = symbolicHotkey(117 + n) else { return done(id, "rejected", "no_hotkey") }
    sendSpaceKey(id, c, f) { guard let s else { return false }; return readSpaces()?.current == s.ids[n - 1] }
}
func sendSpaceKey(_ id: Int, _ c: CGKeyCode, _ f: CGEventFlags, _ arrived: @escaping () -> Bool) {
    if sim == nil, let r = refuse(secureOk: true) { return done(id, "rejected", r) }
    if dryRun { return done(id, "rejected", "dry_run") }
    if sim != nil { simPress(Int(c)) } else { tapKey(c, f) }
    dispatched(id)
    wait(1500, every: 30, arrived) { ok in noteSpace(); done(id, ok ? "confirmed" : "timeout", ok ? nil : "no_confirm") }
}

// MARK: focused field

func attr(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
    var v: CFTypeRef?
    return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
}
struct Field {
    let el: AXUIElement, pid: pid_t, role: String, subrole: String
    var isText: Bool { ["AXTextArea", "AXTextField", "AXComboBox", "AXSearchField"].contains(role) }
    var isSecure: Bool { subrole == "AXSecureTextField" }
    var value: String? { attr(el, kAXValueAttribute) as? String }
    var placeholder: String? { attr(el, kAXPlaceholderValueAttribute) as? String }
    var selection: NSRange? {
        guard let v = attr(el, kAXSelectedTextRangeAttribute), CFGetTypeID(v) == AXValueGetTypeID() else { return nil }
        var r = CFRange(); return AXValueGetValue(v as! AXValue, .cfRange, &r) ? NSRange(location: r.location, length: r.length) : nil
    }
    var canSelect: Bool { var b: DarwinBoolean = false; return AXUIElementIsAttributeSettable(el, kAXSelectedTextRangeAttribute as CFString, &b) == .success && b.boolValue }
    func select(_ r: NSRange) -> Bool {
        var c = CFRange(location: r.location, length: r.length)
        guard let v = AXValueCreate(.cfRange, &c) else { return false }
        return AXUIElementSetAttributeValue(el, kAXSelectedTextRangeAttribute as CFString, v) == .success
    }
}
func focusedField() -> Field? {
    guard let pid = frontPid else { return nil }
    let appEl = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(appEl, 0.4)
    guard let v = attr(appEl, kAXFocusedUIElementAttribute), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
    let el = v as! AXUIElement
    AXUIElementSetMessagingTimeout(el, 0.4)
    var p: pid_t = 0; AXUIElementGetPid(el, &p)
    return Field(el: el, pid: pid, role: attr(el, kAXRoleAttribute) as? String ?? "", subrole: attr(el, kAXSubroleAttribute) as? String ?? "")
}
func clean(_ s: String) -> String {
    s.filter { !"\u{200B}\u{FEFF}\u{2060}".contains($0) }.trimmingCharacters(in: .whitespacesAndNewlines)
}

// MARK: deletion ranges, in UTF-16 units, always ending at the caret

func deletionRange(_ text: String, _ caret: Int, _ unit: String) -> NSRange {
    let ns = text as NSString, caret = min(max(caret, 0), ns.length)
    if unit == "all" { return NSRange(location: 0, length: ns.length) }
    var start = caret
    let ch = { (i: Int) -> unichar in ns.character(at: i) }
    let isNL = { (i: Int) -> Bool in ch(i) == 10 || ch(i) == 13 }
    let isSpace = { (i: Int) -> Bool in UnicodeScalar(ch(i)).map { CharacterSet.whitespaces.contains($0) } ?? false }
    // A period or ASCII mark ends a sentence only before whitespace or the caret, so 3.14 and file.txt stay whole.
    let isEnd = { (i: Int) -> Bool in
        if "。！？…".utf16.contains(ch(i)) { return true }
        return ".!?".utf16.contains(ch(i)) && (i + 1 >= caret || isSpace(i + 1) || isNL(i + 1))
    }
    switch unit {
    case "line":
        if start > 0, isNL(start - 1) { start -= 1; if start > 0, ch(start) == 10, ch(start - 1) == 13 { start -= 1 } }
        else { while start > 0, !isNL(start - 1) { start -= 1 } }
    case "sentence":
        while start > 0, isSpace(start - 1) || isNL(start - 1) { start -= 1 }
        while start > 0, isEnd(start - 1) { start -= 1 }
        while start > 0, !isEnd(start - 1), !isNL(start - 1) { start -= 1 }
    case "word":
        guard caret > 0 else { return NSRange(location: 0, length: 0) }
        let from = ns.rangeOfComposedCharacterSequence(at: max(0, min(caret - 1, max(0, caret - 2000)))).location
        var found: Int?
        if caret > 0 {
            ns.enumerateSubstrings(in: NSRange(location: from, length: caret - from), options: [.byWords, .reverse]) { _, r, _, stop in found = r.location; stop.pointee = true }
            start = found ?? from
        }
    default: break
    }
    return NSRange(location: start, length: caret - start)
}

let units = ["word", "sentence", "line", "all"]
// Sublime's editor exposes AXWindow, without a selectable text range.
func sublimeEditor(_ f: Field, _ terminals: [String]) -> Bool {
    guard let bundle = frontBundle, bundle == "com.sublimetext.4", !terminals.contains(bundle),
          f.pid == frontPid, f.role == "AXWindow", f.subrole == "AXStandardWindow",
          !IsSecureEventInputEnabled(), !f.isSecure else { return false }
    return true
}
var quickEditor: Field?
var quickTime: TimeInterval = 0

func availableUnits(_ f: Field?, _ terminals: [String]) -> [String] {
    if let f, sublimeEditor(f, terminals) { return ["word", "line"] }
    guard let f, f.isText, !f.isSecure, !terminals.contains(frontBundle ?? ""), f.canSelect, f.selection != nil, f.value != nil else { return [] }
    return units
}
func deleteUnit(_ id: Int, _ unit: String, _ terminals: [String]) {
    if let r = refuse(ax: unit != "char", secureOk: unit == "char") { return done(id, "rejected", r) }
    let f = AXIsProcessTrusted() ? focusedField() : nil
    if unit == "char" {
        // In lists and tables this key deletes items, not characters.
        if let f, ["AXTable", "AXOutline", "AXList", "AXRow", "AXCell", "AXBrowser", "AXGrid", "AXImage", "AXButton"].contains(f.role) { return done(id, "rejected", "unknown_focus") }
        if dryRun { return done(id, "rejected", "dry_run") }
        let ok = availableUnits(f, terminals), before = ok.isEmpty ? nil : f?.value, d: Obj = ["units": ok]
        let atStart = f?.selection.map { $0.location == 0 && $0.length == 0 } ?? false
        quickEditor = f
        quickTime = ProcessInfo.processInfo.systemUptime
        tapKey(51, toPid: f?.pid); dispatched(id)
        guard let f, let before, !atStart else { return done(id, "dispatched", nil, d) }
        return wait(250, { f.value != before }) { done(id, $0 ? "confirmed" : "dispatched", nil, d) }
    }
    if let f, sublimeEditor(f, terminals) {
        guard unit == "word" || unit == "line" else { return done(id,"rejected","range_unsupported") }
        guard let start = quickEditor, start.pid == f.pid, CFEqual(start.el, f.el),
              ProcessInfo.processInfo.systemUptime - quickTime < 11 else { return done(id,"rejected","target_changed") }
        guard !dryRun else { return done(id,"rejected","dry_run") }
        // Sublime's macOS bindings: delete previous word, delete current line.
        if unit == "word" { tapKey(51, .maskControl, toPid: f.pid) }
        else { tapKey(40, [.maskControl, .maskShift], toPid: f.pid) }
        quickTime = ProcessInfo.processInfo.systemUptime
        dispatched(id)
        return done(id,"dispatched",nil,["units":["word","line"]])
    }
    guard let f, f.isText else { return done(id, "rejected", "unknown_focus") }
    if f.isSecure { return done(id, "rejected", "secure_input") }
    if terminals.contains(frontBundle ?? "") { return done(id, "rejected", "terminal") }
    guard f.canSelect, let text = f.value, let sel = f.selection, NSMaxRange(sel) <= (text as NSString).length else { return done(id, "rejected", "range_unsupported") }
    let len = (text as NSString).length
    if unit == "all", len > 5000 { return done(id, "rejected", "too_large") }
    let range = sel.length > 0 && unit != "all" ? sel : deletionRange(text, sel.location, unit)
    if range.length == 0 { return done(id, "rejected", "nothing") }
    if dryRun { return done(id, "rejected", "dry_run") }
    guard f.select(range) else { return done(id, "rejected", "range_unsupported") }
    wait(200, { f.selection == range }) { ok in
        guard ok, refuse() == nil, let now = focusedField(), CFEqual(now.el, f.el), f.value == text else {
            _ = f.select(sel); return done(id, "rejected", ok ? "target_changed" : "range_unsupported")
        }
        tapKey(51, toPid: f.pid); dispatched(id)
        wait(400, { ((f.value ?? text) as NSString).length == len - range.length }) { done(id, $0 ? "confirmed" : "timeout", $0 ? nil : "no_confirm", ["units": units]) }
    }
}

// MARK: phrases

// Only suppress a second insertion with positive evidence at the current caret.
func draftMatches(_ value: String?, _ selection: NSRange?, _ text: String) -> Bool {
    guard let value = value else { return false }
    guard let sel = selection else { return value == text }
    let ns = value as NSString
    guard sel.length == 0, sel.location >= 0, sel.location <= ns.length else { return false }
    let before = ns.substring(to: sel.location).components(separatedBy: .newlines).last ?? ""
    let after = ns.substring(from: sel.location).components(separatedBy: .newlines).first ?? ""
    guard after.trimmingCharacters(in: .whitespaces).isEmpty else { return false }
    let line = before.trimmingCharacters(in: .whitespaces)
    return line == text || ["❯", "›", ">", "❱"].contains { line == $0 + " " + text }
}

private var lastPhraseTap: (pid_t, CGWindowID?, AXUIElement?, String)?
func phrase(_ id: Int, _ text: String, submit: Bool, proof: Obj) {
    guard !text.isEmpty, text.utf16.count <= 200,
          text.rangeOfCharacter(from: CharacterSet.controlCharacters.union(.newlines)) == nil
    else { return done(id, "rejected", "unbound") }
    guard let pid = frontPid, held == nil else { return done(id, "rejected", "target_changed") }
    if dryRun { return done(id, "rejected", "dry_run") }
    if let r = refuse() { return done(id, "rejected", r) }
    let field = focusedField()
    if field?.isSecure == true { return done(id, "rejected", "secure_input") }
    let win = focusedWindow(pid).flatMap(windowNumber)
    var existing = false
    if submit, let old = lastPhraseTap, old.0 == pid, old.1 == win, old.3 == text {
        if let el = old.2, let f = field, f.pid == pid, CFEqual(el, f.el) {
            existing = draftMatches(f.value, f.selection, text)
        }
        if let w = win, proof["proofPid"] as? Int == Int(pid), proof["proofWindow"] as? Int == Int(w) {
            existing = true
        }
    }
    guard frontPid == pid else { return done(id, "rejected", "target_changed") }
    if let r = refuse() { return done(id, "rejected", r) }
    lastPhraseTap = nil
    if !existing { typeText(text, toPid: pid) }
    if !submit {
        lastPhraseTap = (pid, win, field?.el, text)
        dispatched(id)
        return done(id, "dispatched", nil, ["submitted": false])
    }
    // Keep Return in the same serialized request as the insert.
    if !existing { usleep(60000) }
    let current = focusedField()
    if current?.isSecure == true { return done(id, "rejected", "secure_input") }
    if let f = field, let now = current, !CFEqual(f.el, now.el) { return done(id, "rejected", "target_changed") }
    if let r = refuse() { return done(id, "rejected", r) }
    guard (win == nil || focusedWindow(pid).flatMap(windowNumber) == win), frontPid == pid else { return done(id, "rejected", "target_changed") }
    tapKey(36, toPid: pid)
    dispatched(id)
    done(id, "dispatched", nil, ["submitted": true, "reused": existing])
}

// MARK: apps

func resolve(_ ids: [String]) -> (String, URL)? {
    for b in ids {
        if b == "default-browser" {
            if let u = NSWorkspace.shared.urlForApplication(toOpen: URL(string: "https://example.com")!), let i = Bundle(url: u)?.bundleIdentifier { return (i, u) }
        } else if let u = NSWorkspace.shared.urlForApplication(withBundleIdentifier: b) { return (b, u) }
    }
    return nil
}
func running(_ b: String) -> NSRunningApplication? { NSRunningApplication.runningApplications(withBundleIdentifier: b).first { !$0.isTerminated } }
func findWindow(_ pid: pid_t, _ part: String) -> AXUIElement? {
    let a = AXUIElementCreateApplication(pid); AXUIElementSetMessagingTimeout(a, 0.4)
    let hits = (attr(a, kAXWindowsAttribute) as? [AXUIElement] ?? []).filter { (attr($0, kAXTitleAttribute) as? String)?.localizedCaseInsensitiveContains(part) ?? false }
    return hits.count == 1 ? hits[0] : nil
}
/// Raises the one window whose title contains `part` and proves it is the focused window of the front app.
/// Windows on other desktops are absent from the accessibility list, but the app's own Window menu can reach them.
func showWindow(_ id: Int, _ bundle: String, _ part: String) {
    if locked { return done(id, "rejected", "screen_locked") }
    if !AXIsProcessTrusted() { return done(id, "rejected", "no_accessibility") }
    if dryRun { return done(id, "rejected", "dry_run") }
    guard let run = running(bundle) else { return done(id, "rejected", "window_missing") }
    let app = AXUIElementCreateApplication(run.processIdentifier)
    AXUIElementSetMessagingTimeout(app, 0.6)
    let isShown = { () -> Bool in
        guard frontPid == run.processIdentifier, let w = attr(app, kAXFocusedWindowAttribute), CFGetTypeID(w) == AXUIElementGetTypeID() else { return false }
        return (attr(w as! AXUIElement, kAXTitleAttribute) as? String)?.contains(part) ?? false
    }
    let kids = { (e: AXUIElement) -> [AXUIElement] in attr(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
    func menuItem() -> AXUIElement? {
        guard let bar = attr(app, kAXMenuBarAttribute), CFGetTypeID(bar) == AXUIElementGetTypeID() else { return nil }
        let hits = kids(bar as! AXUIElement).dropFirst().flatMap { kids($0).flatMap(kids) }.filter { (attr($0, kAXTitleAttribute) as? String)?.contains(part) ?? false }
        return hits.count == 1 ? hits[0] : nil
    }
    var win: AXUIElement?, item: AXUIElement?
    wait(2500, every: 100, { win = findWindow(run.processIdentifier, part); if win == nil { item = menuItem() }; return win != nil || item != nil }) { found in
        guard found else { return done(id, "rejected", "window_missing") }
        if let win {
            AXUIElementSetAttributeValue(win, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
            AXUIElementPerformAction(win, kAXRaiseAction as CFString); AXUIElementSetAttributeValue(win, kAXMainAttribute as CFString, kCFBooleanTrue)
        } else if let item { AXUIElementPerformAction(item, kAXPressAction as CFString) }
        AXUIElementSetAttributeValue(app, kAXFrontmostAttribute as CFString, kCFBooleanTrue)
        dispatched(id)
        wait(2500, every: 40, isShown) { done(id, $0 ? "confirmed" : "timeout", $0 ? nil : "no_confirm") }
    }
}
func openApp(_ id: Int, _ bundles: [String], launch: Bool, window: String?) {
    if locked { return done(id, "rejected", "screen_locked") }
    guard let (b, url) = resolve(bundles) else { return done(id, "rejected", "not_installed") }
    let run = running(b)
    if run == nil && !launch { return done(id, "rejected", "not_running") }
    var win: AXUIElement?
    if let window {
        if !AXIsProcessTrusted() { return done(id, "rejected", "no_accessibility") }
        guard let run, let w = findWindow(run.processIdentifier, window) else { return done(id, "rejected", "window_missing") }
        win = w
    }
    if dryRun { return done(id, "rejected", "dry_run") }
    if let win { AXUIElementPerformAction(win, kAXRaiseAction as CFString) }
    let c = NSWorkspace.OpenConfiguration(); c.activates = true; c.addsToRecentItems = false
    let start = Date()
    NSWorkspace.shared.openApplication(at: url, configuration: c) { _, err in
        DispatchQueue.main.async {
            if err != nil { return done(id, "rejected", "internal") }
            dispatched(id)
            wait(run == nil ? 6000 : 1500, every: 25, { frontBundle == b }) { done(id, $0 ? "confirmed" : "timeout", $0 ? nil : "no_confirm", ["readyMs": Int(Date().timeIntervalSince(start) * 1000)]) }
        }
    }
}
for n in [NSWorkspace.didLaunchApplicationNotification, NSWorkspace.didTerminateApplicationNotification] {
    NSWorkspace.shared.notificationCenter.addObserver(forName: n, object: nil, queue: .main) { _ in emit(["event": "apps"]) }
}

// MARK: processes, for Agent Recall. Arguments are compared here; only the matching option names leave this process.

func procEntry(_ pid: pid_t) -> kinfo_proc? {
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, pid], k = kinfo_proc(), n = MemoryLayout<kinfo_proc>.stride
    return sysctl(&mib, 4, &k, &n, nil, 0) == 0 && n > 0 && k.kp_proc.p_pid == pid ? k : nil
}
func myProcesses() -> [kinfo_proc]? {
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_UID, Int32(getuid())], n = 0
    guard sysctl(&mib, 4, nil, &n, nil, 0) == 0 else { return nil }
    n += 64 * MemoryLayout<kinfo_proc>.stride
    var all = [kinfo_proc](repeating: kinfo_proc(), count: n / MemoryLayout<kinfo_proc>.stride)
    guard sysctl(&mib, 4, &all, &n, nil, 0) == 0 else { return nil }
    return Array(all.prefix(n / MemoryLayout<kinfo_proc>.stride))
}
func procName(_ k: kinfo_proc) -> String {
    var buf = [CChar](repeating: 0, count: 4096)
    if proc_pidpath(k.kp_proc.p_pid, &buf, 4096) > 0 { return (String(cString: buf) as NSString).lastPathComponent }
    var c = k.kp_proc.p_comm; return withUnsafeBytes(of: &c) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
}
func shortName(_ k: kinfo_proc) -> String { var c = k.kp_proc.p_comm; return withUnsafeBytes(of: &c) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) } }
func procArgs(_ pid: pid_t) -> [String] {
    var mib: [Int32] = [CTL_KERN, KERN_PROCARGS2, pid], n = 0
    guard sysctl(&mib, 3, nil, &n, nil, 0) == 0, n > 4 else { return [] }
    var b = [UInt8](repeating: 0, count: n)
    guard sysctl(&mib, 3, &b, &n, nil, 0) == 0, n > 4 else { return [] }
    let argc = Int(b.withUnsafeBytes { $0.loadUnaligned(as: Int32.self) }); var i = 4, out: [String] = []
    while i < n, b[i] != 0 { i += 1 }; while i < n, b[i] == 0 { i += 1 }
    while i < n, out.count < argc { let s = i; while i < n, b[i] != 0 { i += 1 }; out.append(String(decoding: b[s..<i], as: UTF8.self)); i += 1 } // stops before the environment
    return out
}
func procFolder(_ pid: pid_t) -> String {
    var v = proc_vnodepathinfo(); let n = Int32(MemoryLayout<proc_vnodepathinfo>.size)
    guard proc_pidinfo(pid, PROC_PIDVNODEPATHINFO, 0, &v, n) == n else { return "" }
    return withUnsafeBytes(of: &v.pvi_cdir.vip_path) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
}
/// Parents up to the program that owns the terminal, nearest first.
func parents(_ k: kinfo_proc) -> [Obj] {
    var out: [Obj] = [], p = k.kp_eproc.e_ppid
    while p > 1, out.count < 16, let e = procEntry(p) { out.append(["pid": p, "name": procName(e)]); p = e.kp_eproc.e_ppid }
    return out
}
func procObj(_ k: kinfo_proc, _ cli: String?) -> Obj {
    let t = k.kp_proc.p_un.__p_starttime, tty = devname(k.kp_eproc.e_tdev, S_IFCHR).map { String(cString: $0) } ?? ""
    return ["cli": cli ?? "", "pid": k.kp_proc.p_pid, "start": "\(t.tv_sec).\(t.tv_usec)", "tty": tty, "fg": k.kp_eproc.e_pgid == k.kp_eproc.e_tpgid, "folder": procFolder(k.kp_proc.p_pid), "parents": parents(k)]
}
/// Assistants on a terminal. `batch` lists the options that make one a one-shot or background run.
func assistants(_ batch: [String: [String]]) -> [Obj]? {
    guard let all = myProcesses() else { return nil }
    return all.filter { $0.kp_eproc.e_tdev != -1 && $0.kp_proc.p_stat != SZOMB }.compactMap { k in
        let short = shortName(k); var cli: String?
        if short == "claude" || short == "codex" || short == "pi" { cli = short }
        guard cli != nil || short == "node" || short == "bun" else { return nil }
        let args = procArgs(k.kp_proc.p_pid)
        if cli == nil, args.count > 1 {
            let entry = args[1] as NSString
            if entry.lastPathComponent == "dsh-tui" || args[1].hasSuffix("/@deepseek-harness-tui/dsh-tui/bin/dsh-tui.js") { cli = "dsh-tui" }
        }
        if cli == nil, args.first == "pi" || (args.count > 1 && ((args[1] as NSString).lastPathComponent == "pi" || args[1].contains("/pi-coding-agent/"))) { cli = "pi" }
        guard let cli, !args.dropFirst().contains(where: { (batch[cli] ?? []).contains($0) }) else { return nil }
        return procObj(k, cli)
    }
}

// MARK: windows by number

typealias AXWindowFn = @convention(c) (AXUIElement, UnsafeMutablePointer<CGWindowID>) -> AXError
typealias WindowSpacesFn = @convention(c) (Int32, Int32, CFArray) -> Unmanaged<CFArray>?
let axWindowFn = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "_AXUIElementGetWindow").map { unsafeBitCast($0, to: AXWindowFn.self) }
let windowSpacesFn = dlsym(sky, "CGSCopySpacesForWindows").map { unsafeBitCast($0, to: WindowSpacesFn.self) }
func windowNumber(_ e: AXUIElement) -> CGWindowID? { var n: CGWindowID = 0; return axWindowFn?(e, &n) == .success && n != 0 ? n : nil }
func focusedWindow(_ pid: pid_t) -> AXUIElement? {
    let app = AXUIElementCreateApplication(pid); AXUIElementSetMessagingTimeout(app, 0.4)
    guard let w = attr(app, kAXFocusedWindowAttribute), CFGetTypeID(w) == AXUIElementGetTypeID() else { return nil }
    return (w as! AXUIElement)
}
func spaceOf(_ w: CGWindowID) -> Int? {
    guard let connFn, let windowSpacesFn, let a = windowSpacesFn(connFn(), 7, [NSNumber(value: w)] as CFArray)?.takeRetainedValue() as? [Int], a.count == 1 else { return nil }
    return a[0]
}
func windowOwners() -> [CGWindowID: pid_t] {
    var m: [CGWindowID: pid_t] = [:]
    for w in CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as? [Obj] ?? [] where (w[kCGWindowLayer as String] as? Int) == 0 { if let n = w[kCGWindowNumber as String] as? CGWindowID, let p = w[kCGWindowOwnerPID as String] as? pid_t { m[n] = p } }
    return m
}
// One read-only get event, using the two apps' published scripting dictionaries.
// iTerm2: current window → current session → tty. Terminal: window 1 → selected tab → tty.
func selectedTTY(_ pid: pid_t, iTerm: Bool) -> String? {
    typealias D = NSAppleEventDescriptor
    func code(_ s: String) -> UInt32 { s.utf8.reduce(0) { ($0 << 8) | UInt32($1) } }
    var ref = D.null()
    let properties = iTerm ? ["Crwn", "Wcsn", "Stty"] : ["cwin", "tcnt", "ttty"]
    for name in properties {
        let obj = D.record()
        obj.setDescriptor(D(typeCode: code(name == "cwin" ? "cwin" : "prop")), forKeyword: code("want"))
        obj.setDescriptor(D(enumCode: code(name == "cwin" ? "indx" : "prop")), forKeyword: code("form"))
        obj.setDescriptor(name == "cwin" ? D(int32: 1) : D(typeCode: code(name)), forKeyword: code("seld"))
        obj.setDescriptor(ref, forKeyword: code("from"))
        guard let next = obj.coerce(toDescriptorType: code("obj ")) else { return nil }
        ref = next
    }
    let event = D(eventClass: code("core"), eventID: code("getd"), targetDescriptor: D(processIdentifier: pid), returnID: -1, transactionID: 0)
    event.setParam(ref, forKeyword: code("----"))
    let reply = try? event.sendEvent(options: [.waitForReply, .neverInteract], timeout: 0.5)
    return reply?.paramDescriptor(forKeyword: code("----"))?.stringValue
}
// Read only the selected terminal device. Never prompt for Automation permission.
private var terminalQueries: [String: NSAppleScript] = [:]
func terminalDevice(_ app: String, _ window: CGWindowID?) -> String? {
    guard let window, let pid = frontPid else { return nil }
    let query: String
    switch app {
    case "com.googlecode.iterm2": query = "tty of current session of current window"
    case "com.apple.Terminal": query = "tty of selected tab of front window"
    default: return nil
    }
    let target = NSAppleEventDescriptor(bundleIdentifier: app)
    guard AEDeterminePermissionToAutomateTarget(target.aeDesc, typeWildCard, typeWildCard, false) == noErr else { return nil }
    if let tty = selectedTTY(pid, iTerm: app == "com.googlecode.iterm2"), tty.hasPrefix("/dev/tty") {
        guard frontPid == pid, focusedWindow(pid).flatMap(windowNumber) == window else { return nil }
        return tty
    }
    var error: NSDictionary?
    let source = "with timeout of 1 second\n tell application id \"\(app)\" to return \(query)\nend timeout"
    guard let script = terminalQueries[app] ?? NSAppleScript(source: source) else { return nil }
    terminalQueries[app] = script
    let result = script.executeAndReturnError(&error)
    guard error == nil,
          frontPid == pid, focusedWindow(pid).flatMap(windowNumber) == window,
          let tty = result.stringValue, tty.hasPrefix("/dev/tty") else { return nil }
    return tty
}
// Inventory selected sessions without activating a window. Reject reordered snapshots.
func terminalWindows(_ app: String) -> [String: Int] {
    guard ["com.apple.Terminal", "com.googlecode.iterm2"].contains(app) else { return [:] }
    guard let pid = running(app)?.processIdentifier else { return [:] }
    let target = NSAppleEventDescriptor(bundleIdentifier: app)
    guard AEDeterminePermissionToAutomateTarget(target.aeDesc, typeWildCard, typeWildCard, false) == noErr else { return [:] }
    let selected = app == "com.apple.Terminal" ? "selected tab" : "current session"
    let source = """
    with timeout of 2 seconds
        tell application id "\(app)" to return {id of windows, tty of \(selected) of windows, id of windows}
    end timeout
    """
    var error: NSDictionary?
    guard let r = NSAppleScript(source: source)?.executeAndReturnError(&error), error == nil,
          let ids = r.atIndex(1), let devices = r.atIndex(2), let check = r.atIndex(3),
          ids.numberOfItems > 0, ids.numberOfItems == devices.numberOfItems, ids.numberOfItems == check.numberOfItems else { return [:] }
    let owners = windowOwners()
    var found: [String: Int] = [:]
    for i in 1...ids.numberOfItems {
        guard let id = ids.atIndex(i)?.int32Value, check.atIndex(i)?.int32Value == id else { return [:] }
        if id <= 0 { continue }
        guard owners[CGWindowID(id)] == pid, let tty = devices.atIndex(i)?.stringValue, tty.hasPrefix("/dev/tty") else { continue }
        guard found[tty] == nil else { return [:] }
        found[tty] = Int(id)
    }
    return found
}
/// Which candidates a window title and folder point to. The title itself never leaves this process.
func matches(_ title: String, _ folder: String?, _ cands: [Obj]) -> Obj {
    let words = Set(title.components(separatedBy: CharacterSet.alphanumerics.inverted))
    func hits(_ f: (Obj) -> Bool) -> [String] { cands.filter(f).compactMap { $0["k"] as? String } }
    return ["title": hits { ($0["titles"] as? [String] ?? []).contains { !$0.isEmpty && title.contains($0) } },
            "tty": hits { ($0["ttys"] as? [String] ?? []).contains { words.contains($0) } },
            "folder": hits { c in guard let folder, let own = c["folder"] as? String, !own.isEmpty, let name = c["name"] as? String else { return false }; return own == folder && words.contains(name) }]
}
func desktopNumber(_ space: Int?) -> Any { space.flatMap { s in readSpaces()?.ids.firstIndex(of: s) }.map { $0 + 1 } as Any? ?? NSNull() }
/// Brings one window forward by its number and proves that it has the focus. Follows it to its desktop by the user's own shortcut.
// Only ordinary app windows. Do not return window titles or AX text.
func desktopInventory(_ bundles: [String]) -> Obj {
    let list = CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as? [Obj] ?? []
    var out: Obj = [:]
    let spaces = readSpaces()
    for b in bundles {
        guard let app = running(b) else {
            if resolve([b]) != nil { out[b] = ["running": false, "windows": []] as Obj }
            continue
        }
        let pid = app.processIdentifier
        let focus = frontPid == pid && AXIsProcessTrusted() ? focusedWindow(pid).flatMap(windowNumber) : nil
        var windows: [Obj] = []
        for w in list {
            guard w[kCGWindowOwnerPID as String] as? pid_t == pid,
                  w[kCGWindowLayer as String] as? Int == 0,
                  let n = w[kCGWindowNumber as String] as? CGWindowID,
                  let rect = w[kCGWindowBounds as String] as? Obj,
                  (rect["Width"] as? Double ?? 0) >= 240, (rect["Height"] as? Double ?? 0) >= 150 else { continue }
            let space = spaceOf(n)
            let visible = w[kCGWindowIsOnscreen as String] as? Bool == true
            let active = focus == n && visible && (space == nil || space == spaces?.current)
            let desk = space.flatMap { spaces?.ids.firstIndex(of: $0) }.map { $0 + 1 }
            guard space != nil || active else { continue }
            windows.append(["id": Int(n), "desktop": desk as Any? ?? NSNull(), "active": active] as Obj)
        }
        out[b] = ["running": true, "windows": windows] as Obj
    }
    return out
}
func raiseWindow(_ id: Int, _ bundle: String, _ win: CGWindowID) {
    if let r = refuse(ax: true, secureOk: true) { return done(id, "rejected", r) }
    guard let run = running(bundle), windowOwners()[win] == run.processIdentifier else { return done(id, "rejected", "window_missing") }
    if dryRun { return done(id, "rejected", "dry_run") }
    let pid = run.processIdentifier, app = AXUIElementCreateApplication(pid); AXUIElementSetMessagingTimeout(app, 0.6)
    let element = { () -> AXUIElement? in (attr(app, kAXWindowsAttribute) as? [AXUIElement] ?? []).first { windowNumber($0) == win } }
    let isShown = { frontPid == pid && focusedWindow(pid).flatMap(windowNumber) == win }
    func bring(_ w: AXUIElement) {
        AXUIElementSetAttributeValue(w, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
        AXUIElementPerformAction(w, kAXRaiseAction as CFString); AXUIElementSetAttributeValue(w, kAXMainAttribute as CFString, kCFBooleanTrue)
        AXUIElementSetAttributeValue(app, kAXFrontmostAttribute as CFString, kCFBooleanTrue)
        dispatched(id); wait(1800, every: 30, isShown) { done(id, $0 ? "confirmed" : "timeout", $0 ? nil : "no_confirm") }
    }
    if isShown() { return done(id, "confirmed") }
    if let w = element() { return bring(w) }
    noteSpace()
    guard let space = spaceOf(win), let s = readSpaces(), space != s.current else { return done(id, "rejected", "window_hidden") } // a background tab, for example
    guard let i = s.ids.firstIndex(of: space), i < 9, let (c, f) = symbolicHotkey(118 + i) else { return done(id, "rejected", "no_hotkey") }
    tapKey(c, f); dispatched(id)
    var w: AXUIElement?
    wait(2500, every: 40, { guard readSpaces()?.current == space else { return false }; w = element(); return w != nil }) { _ in
        noteSpace()
        guard let w else { return done(id, "timeout", "window_hidden") }
        bring(w)
    }
}
// Window changes inside the terminal apps. App switches are announced by the system anyway.
var watched: Set<String> = [], windowObserver: (pid: pid_t, ref: AXObserver)?
func watchFront() {
    guard let b = frontBundle, watched.contains(b), let pid = frontPid, AXIsProcessTrusted(), windowObserver?.pid != pid else { return }
    if let o = windowObserver { CFRunLoopRemoveSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(o.ref), .defaultMode); windowObserver = nil }
    var o: AXObserver?
    guard AXObserverCreate(pid, { _, _, _, _ in emit(["event": "focus"]) }, &o) == .success, let o else { return }
    AXObserverAddNotification(o, AXUIElementCreateApplication(pid), kAXFocusedWindowChangedNotification as CFString, nil)
    CFRunLoopAddSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(o), .defaultMode); windowObserver = (pid, o)
}
NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { _ in if !watched.isEmpty { watchFront(); emit(["event": "focus"]) } }

// MARK: pointer

// NT9 remote cursor. Never hide or replace the system cursor.
final class NT9PointerView: NSView {
    var shape = "arrow"
    var pulse = false
    override func draw(_ dirty: NSRect) {
        NSColor.clear.setFill()
        dirty.fill(using: .copy)
        let red = NSColor(srgbRed: 1, green: 0.12, blue: 0.21, alpha: 1)
        func circle(_ r: CGFloat) {
            let path = NSBezierPath(ovalIn: NSRect(x: 40-r, y: 40-r, width: 2*r, height: 2*r))
            NSColor.black.withAlphaComponent(0.72).setStroke(); path.lineWidth = 6; path.stroke()
            NSColor.white.setStroke(); path.lineWidth = 4.5; path.stroke()
            red.setStroke(); path.lineWidth = 3; path.stroke()
        }
        if pulse { circle(30) }
        if shape == "ring" { circle(pulse ? 12 : 17); if dragging { circle(22) }; return }
        let a = NSBezierPath()
        a.move(to: NSPoint(x:40,y:40))
        for (x,y) in [(41,12),(48,19),(54,7),(60,10),(54,22),(65,22)] {
            a.line(to: NSPoint(x:x,y:y))
        }
        a.close(); a.lineJoinStyle = .round
        NSColor.black.setStroke(); a.lineWidth = 5; a.stroke()
        NSColor.white.setStroke(); a.lineWidth = 3; a.stroke()
        red.setFill(); a.fill()
    }
}
final class NT9Pointer {
    let panel = NSPanel(contentRect:NSRect(x:0,y:0,width:80,height:80),styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
    let view = NT9PointerView(frame:NSRect(x:0,y:0,width:80,height:80))
    private var hideTimer: Timer?, pulseTimer: Timer?
    init() {
        panel.title = "NT9 Remote Cursor"
        panel.isOpaque=false; panel.backgroundColor = .clear
        panel.ignoresMouseEvents=true; panel.hidesOnDeactivate=false; panel.hasShadow=false
        panel.level = .statusBar; panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        panel.contentView=view
    }
    func hide() {
        hideTimer?.invalidate(); hideTimer=nil
        pulseTimer?.invalidate(); pulseTimer=nil
        view.pulse=false; view.needsDisplay=true
        panel.orderOut(nil)
    }
    func show(_ p: CGPoint, _ style: String, _ clicked: Bool) {
        if view.shape != style { view.shape=style; view.needsDisplay=true }
        if clicked {
            view.pulse=true; view.needsDisplay=true
            pulseTimer?.invalidate()
            pulseTimer=Timer.scheduledTimer(withTimeInterval:0.22,repeats:false) { [weak self] _ in
                self?.view.pulse=false; self?.view.needsDisplay=true
            }
        }
        let h=CGDisplayBounds(CGMainDisplayID()).height
        panel.setFrameOrigin(NSPoint(x:p.x-40,y:h-p.y-40))
        if !panel.isVisible { panel.orderFrontRegardless() }
        hideTimer?.invalidate()
        hideTimer=Timer.scheduledTimer(withTimeInterval:2,repeats:false) { [weak self] _ in self?.hide() }
    }
}
var remotePointer: NT9Pointer?
func showRemote(_ p: CGPoint, _ style: String, click: Bool = false) {
    guard !dryRun, onlyPid == nil, !locked, ["arrow","ring"].contains(style) else { remotePointer?.hide(); return }
    if remotePointer == nil {
        NSApplication.shared.setActivationPolicy(.accessory)
        remotePointer=NT9Pointer()
    }
    remotePointer?.show(p,style,click)
}
var lastTap = (at: Date.distantPast, count: 0, p: CGPoint.zero)
func pointer() -> CGPoint { CGEvent(source: nil)?.location ?? .zero }
var dragging = false
var dragLease: Timer?
func leftEdge(_ down: Bool) {
    let p=pointer()
    if down {
        let now=Date()
        let again=now.timeIntervalSince(lastTap.at)<NSEvent.doubleClickInterval && hypot(p.x-lastTap.p.x,p.y-lastTap.p.y)<5
        lastTap=(now,again ? min(3,lastTap.count+1) : 1,p)
    }
    let e=CGEvent(mouseEventSource:source,mouseType:down ? .leftMouseDown : .leftMouseUp,mouseCursorPosition:p,mouseButton:.left)
    e?.setIntegerValueField(.mouseEventClickState,value:Int64(lastTap.count))
    post(e)
}
func endDrag() {
    dragLease?.invalidate(); dragLease = nil
    guard dragging else { return }
    dragging = false
    leftEdge(false)
}
func refreshDrag() {
    dragLease?.invalidate()
    dragLease = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: false) { _ in endDrag() }
}
func beginDrag() {
    if !dragging {
        leftEdge(true)
        dragging = true
    }
    refreshDrag()
}
func movePointer(_ dx: Double, _ dy: Double, _ style: String) {
    var n: UInt32 = 0, ids = [CGDirectDisplayID](repeating: 0, count: 16)
    CGGetActiveDisplayList(16, &ids, &n)
    let here = pointer(), rects = ids.prefix(Int(n)).map(CGDisplayBounds)
    var p = CGPoint(x: here.x + dx, y: here.y + dy)
    if !rects.contains(where: { $0.contains(p) }), let r = rects.first(where: { $0.contains(here) }) ?? rects.first {
        p.x = min(max(p.x, r.minX), r.maxX - 1); p.y = min(max(p.y, r.minY), r.maxY - 1)
    }
    if dragging { refreshDrag() }
    let e = CGEvent(mouseEventSource: source, mouseType: dragging ? .leftMouseDragged : .mouseMoved, mouseCursorPosition: p, mouseButton: .left)
    e?.setIntegerValueField(.mouseEventDeltaX, value: Int64(dx)); e?.setIntegerValueField(.mouseEventDeltaY, value: Int64(dy))
    post(e)
    if dx != 0 || dy != 0 || (dragging && style == "ring") { showRemote(p,style) }
}
func click() { leftEdge(true); leftEdge(false) }

// MARK: commands

func capabilities() -> Obj {
    reported = layout()
    let s = readSpaces()
    let direct = (1...9).map { n in symbolicHotkey(117 + n) != nil && (s.map { n <= $0.ids.count } ?? true) }
    return ["ax": AXIsProcessTrusted(), "post": CGPreflightPostEventAccess(), "locked": locked,
            "workspace": ["count": s?.ids.count ?? 0, "current": s.flatMap { x in x.current.flatMap { x.ids.firstIndex(of: $0) }.map { $0 + 1 } } as Any? ?? NSNull(),
                          "direct": direct, "step": symbolicHotkey(79) != nil && symbolicHotkey(81) != nil] as Obj]
}
// The phone selects a named action only. Resolve the configured app again at dispatch.
func deckKey(_ id: Int, _ op: String, _ bundles: [String]) {
    guard let (target, _) = resolve(bundles), let pid = frontPid, target == frontBundle,
          !dragging, held == nil else { return done(id, "rejected", "target_changed") }
    if let reason = refuse() { return done(id, "rejected", reason) }
    guard !dryRun else { return done(id, "rejected", "dry_run") }
    let cmd = CGEventFlags.maskCommand, shift = cmd.union(.maskShift)
    let safari = target == "com.apple.Safari" || target == "com.apple.SafariTechnologyPreview"
    let browser: [String:(CGKeyCode, CGEventFlags)] = [
        "back": (33,cmd), "forward": (30,cmd), "reload": (15,cmd), "address": (37,cmd),
        "newTab": (17,cmd), "closeTab": (13,cmd), "prevTab": (48,[.maskControl,.maskShift]),
        "nextTab": (48,.maskControl), "hardReload": (15,safari ? cmd.union(.maskAlternate) : shift),
        "copyURL": (37,cmd), "newWindow": (45,cmd), "restoreTab": (17,shift)
    ]
    let editor: [String:(CGKeyCode, CGEventFlags)] = [
        "undo": (6,cmd), "selectAll": (0,cmd), "copy": (8,cmd),
        "paste": (9,cmd), "save": (1,cmd), "newline": (36,[])
    ]
    if op == "newline" {
        guard ["com.sublimetext.4","com.apple.TextEdit"].contains(target), let w = focusedWindow(pid),
              attr(w,kAXSubroleAttribute) as? String == "AXStandardWindow",
              (attr(w,"AXSheets") as? [AXUIElement] ?? []).isEmpty,
              (attr(w,"AXModal") as? Bool) != true else { return done(id,"rejected","target_changed") }
    }
    let map = bundles.contains("default-browser") || ["com.apple.Safari","com.google.Chrome","org.mozilla.firefox","com.microsoft.edgemac"].contains(target) ? browser : editor
    guard let (code,flags) = map[op], frontPid == pid, frontBundle == target else {
        return done(id, "rejected", "target_changed")
    }
    let board = NSPasteboard.general
    let before = board.changeCount
    tapKey(code,flags,toPid:pid)
    dispatched(id)
    func verifyCopy() {
        wait(550, { board.changeCount != before }) { ok in
            done(id, ok ? "confirmed" : "timeout", ok ? nil : "nothing_copied")
        }
    }
    if op == "copyURL" {
        DispatchQueue.main.asyncAfter(deadline:.now() + 0.16) {
            guard frontPid == pid, frontBundle == target, refuse(ax:true) == nil,
                  let field = focusedField(), field.pid == pid, !field.isSecure,
                  ["AXTextField","AXComboBox","AXSearchField"].contains(field.role),
                  (field.selection?.length ?? 0) > 0, frontPid == pid else {
                return done(id,"rejected","target_changed")
            }
            tapKey(8,cmd,toPid:pid)
            verifyCopy()
        }
    } else if op == "copy" { verifyCopy() }
    else { done(id,"dispatched") }
}

func handle(_ m: Obj) {
    guard let id = m["id"] as? Int, let cmd = m["cmd"] as? String else { return }
    let terminals = m["terminals"] as? [String] ?? []
    func simple(_ f: () -> Void) {
        if let r = refuse(secureOk: true) { return done(id, "rejected", r) }
        if dryRun { return done(id, "rejected", "dry_run") }
        f(); dispatched(id); done(id, "dispatched")
    }
    switch cmd {
    case "caps": done(id, "ok", nil, capabilities())
    case "resolve":
        let items = (m["items"] as? [[String]] ?? []).map { ids -> Any in
            guard let (b, u) = resolve(ids) else { return NSNull() }
            return ["bundleId": b, "name": FileManager.default.displayName(atPath: u.path).replacingOccurrences(of: ".app", with: ""), "running": running(b) != nil] as Obj
        }
        done(id, "ok", nil, ["items": items])
    case "guard": // may anything be typed at all right now?
        let r = refuse() ?? (dryRun ? "dry_run" : nil)
        done(id, r == nil ? "ok" : "rejected", r)
    case "gate": // may a window be opened and checked at all right now?
        let r = locked ? "screen_locked" : !AXIsProcessTrusted() ? "no_accessibility" : resolve(m["bundleIds"] as? [String] ?? []) == nil ? "terminal_missing" : dryRun ? "dry_run" : nil
        done(id, r == nil ? "ok" : "rejected", r)
    case "openIn":
        if locked { return done(id, "rejected", "screen_locked") }
        if dryRun { return done(id, "rejected", "dry_run") }
        guard let file = m["file"] as? String, let (_, app) = resolve([m["bundleId"] as? String ?? ""]) else { return done(id, "rejected", "terminal_missing") }
        let c = NSWorkspace.OpenConfiguration(); c.activates = true; c.addsToRecentItems = false
        NSWorkspace.shared.open([URL(fileURLWithPath: file)], withApplicationAt: app, configuration: c) { _, err in
            DispatchQueue.main.async { done(id, err == nil ? "ok" : "rejected", err == nil ? nil : "terminal_failed") }
        }
    case "window": showWindow(id, m["bundleId"] as? String ?? "", m["window"] as? String ?? "")
    case "front": done(id, "ok", nil, ["bundleId": frontBundle ?? "", "pid": frontPid ?? 0])
    case "app": openApp(id, m["bundleIds"] as? [String] ?? [], launch: m["launch"] as? Bool ?? false, window: m["window"] as? String)
    case "procs":
        if let pids = m["pids"] as? [Int] { return done(id, "ok", nil, ["procs": pids.compactMap { procEntry(pid_t($0)).map { procObj($0, nil) } }]) }
        guard let list = assistants(m["batch"] as? [String: [String]] ?? [:]) else { return done(id, "rejected", "internal") }
        done(id, "ok", nil, ["procs": list])
    case "focused":
        guard !locked, AXIsProcessTrusted(), let pid = frontPid else { return done(id, "rejected", locked ? "screen_locked" : "no_accessibility") }
        let w = focusedWindow(pid), n = w.flatMap(windowNumber), space = n.flatMap(spaceOf) ?? readSpaces()?.current
        let folder = w.flatMap { attr($0, kAXDocumentAttribute) as? String }.flatMap { URL(string: $0) }.flatMap { $0.isFileURL ? $0.resolvingSymlinksInPath().path : nil }
        let device = m["tty"] as? Bool == true ? terminalDevice(frontBundle ?? "", n) : nil
        done(id, "ok", nil, ["terminalTTY": device as Any? ?? NSNull(), "bundleId": frontBundle ?? "", "pid": pid, "window": n.map { Int($0) } as Any? ?? NSNull(), "space": space as Any? ?? NSNull(), "desktop": desktopNumber(space),
                             "hits": matches(w.flatMap { attr($0, kAXTitleAttribute) as? String } ?? "", folder, m["cands"] as? [Obj] ?? [])])
    case "match": done(id, "ok", nil, ["hits": matches(m["title"] as? String ?? "", m["folder"] as? String, m["cands"] as? [Obj] ?? [])])
    case "desktopInventory":
        guard !locked else { return done(id, "rejected", "screen_locked") }
        done(id, "ok", nil, ["apps": desktopInventory(m["bundles"] as? [String] ?? [])])
    case "itermWindows":
        guard !locked && AXIsProcessTrusted() else { return done(id, "rejected", "unavailable") }
        done(id, "ok", nil, ["devices": terminalWindows(m["bundleId"] as? String ?? "com.googlecode.iterm2")])
    case "windows":
        let owners = windowOwners(); var out: Obj = [:]
        for n in m["ids"] as? [Int] ?? [] where owners[CGWindowID(n)] != nil { let s = spaceOf(CGWindowID(n)); out["\(n)"] = ["space": s as Any? ?? NSNull(), "desktop": desktopNumber(s)] as Obj }
        done(id, "ok", nil, ["windows": out])
    case "raise": raiseWindow(id, m["bundleId"] as? String ?? "", CGWindowID(m["window"] as? Int ?? 0))
    case "watch": watched = Set(m["bundleIds"] as? [String] ?? []); watchFront(); done(id, "ok")
    case "goto":
        guard let n = m["n"] as? Int, (1...9).contains(n) else { return done(id, "rejected", "internal") }
        gotoDesktop(id, n)
    case "back":
        noteSpace(); recheck()
        guard let s = readSpaces(), let t = previousDesktop(s), let i = s.ids.firstIndex(of: t) else { return done(id, "rejected", "no_history") }
        i < 9 ? gotoDesktop(id, i + 1) : done(id, "rejected", "no_hotkey")
    case "recheck": recheck(); done(id, "ok")
    case "sim":
        guard sim != nil else { return done(id, "rejected", "internal") }
        sim = (m["ids"] as? [Int] ?? [], m["current"] as? Int, Set(m["keys"] as? [Int] ?? []))
        if m["announce"] as? Bool ?? true { noteSpace() }
        done(id, "ok")
    case "step":
        guard let (c, f) = symbolicHotkey((m["dir"] as? Int ?? 1) < 0 ? 79 : 81) else { return done(id, "rejected", "no_hotkey") }
        let was = readSpaces()?.current
        sendSpaceKey(id, c, f) { was != nil && readSpaces()?.current != was }
    case "del": deleteUnit(id, m["unit"] as? String ?? "", terminals)
    case "phrase": phrase(id, m["text"] as? String ?? "", submit: m["submit"] as? Bool == true, proof: m)
    case "cursorHide": remotePointer?.hide(); done(id, "ok")
    case "dragStart": simple { beginDrag(); showRemote(pointer(),m["cursor"] as? String ?? "off",click:true) }
    case "dragEnd": endDrag(); remotePointer?.view.needsDisplay=true; done(id, "dispatched")
    case "move": simple { movePointer(m["dx"] as? Double ?? 0, m["dy"] as? Double ?? 0, m["cursor"] as? String ?? "off") }
    case "tap": simple { click(); showRemote(pointer(),m["cursor"] as? String ?? "off",click:true) }
    case "rightClick": simple {
        let p = pointer()
        showRemote(p,m["cursor"] as? String ?? "off",click:true)
        for kind in [CGEventType.rightMouseDown, .rightMouseUp] {
            let e = CGEvent(mouseEventSource: source, mouseType: kind, mouseCursorPosition: p, mouseButton: .right)
            e?.setIntegerValueField(.mouseEventClickState, value: 1)
            post(e)
        }
    }
    case "scroll":
        guard let dy = m["dy"] as? Int, (-300...300).contains(dy) else { return done(id, "rejected", "internal") }
        simple { post(CGEvent(scrollWheelEvent2Source: source, units: .pixel, wheelCount: 1, wheel1: Int32(-dy), wheel2: 0, wheel3: 0)) }
    case "middle":
        guard !dragging else { return done(id,"rejected","busy") }
        simple {
            let p=pointer()
            showRemote(p,"ring",click:true)
            for kind in [CGEventType.otherMouseDown,.otherMouseUp] {
                let e=CGEvent(mouseEventSource:source,mouseType:kind,mouseCursorPosition:p,mouseButton:.center)
                e?.setIntegerValueField(.mouseEventButtonNumber,value:2)
                e?.setIntegerValueField(.mouseEventClickState,value:1)
                post(e)
            }
        }
    case "inputKey", "tileKey":
        guard !dragging, held == nil, let pid=frontPid else {return done(id,"rejected","busy")}
        if let reason=refuse(){return done(id,"rejected",reason)}
        if dryRun {return done(id,"rejected","dry_run")}
        if focusedField()?.isSecure == true {return done(id,"rejected","secure_input")}
        var code: CGKeyCode=0, flags: CGEventFlags=[]
        if cmd=="tileKey" {
            guard let pair=parseHotkey(m["key"] as? String ?? "") else {return done(id,"rejected","bad_hotkey")}
            (code,flags)=pair
        } else {
            guard let k=m["code"] as? Int, let mods=m["mods"] as? Int, (0...15).contains(mods),
                  ((0...51).contains(k) && k != 10) || [53,123,124,125,126].contains(k) else {return done(id,"rejected","bad_hotkey")}
            code=CGKeyCode(k)
            if mods & 1 != 0 {flags.insert(.maskShift)}
            if mods & 2 != 0 {flags.insert(.maskCommand)}
            if mods & 4 != 0 {flags.insert(.maskControl)}
            if mods & 8 != 0 {flags.insert(.maskAlternate)}
        }
        guard frontPid==pid else {return done(id,"rejected","target_changed")}
        lastPhraseTap=nil
        tapKey(code,flags,toPid:pid)
        dispatched(id);done(id,"dispatched")
    case "tidy", "lineBreak":
        if let reason = refuse() { return done(id,"rejected",reason) }
        guard !dryRun else { return done(id,"rejected","dry_run") }
        guard !dragging, held == nil, let pid = frontPid else { return done(id,"rejected","busy") }
        if focusedField()?.isSecure == true { return done(id,"rejected","secure_input") }
        guard frontPid == pid else { return done(id,"rejected","target_changed") }
        if cmd == "tidy" {
            // Unhandled Option-Delete can delete a word. Never send outside Doubao IME.
            guard let src = TISCopyCurrentKeyboardInputSource()?.takeRetainedValue(),
                  let raw = TISGetInputSourceProperty(src,kTISPropertyInputSourceID),
                  (Unmanaged<CFString>.fromOpaque(raw).takeUnretainedValue() as String).lowercased().hasPrefix("com.bytedance.inputmethod.doubaoime"),
                  !NSRunningApplication.runningApplications(withBundleIdentifier:"com.bytedance.inputmethod.doubaoime").isEmpty,
                  frontPid == pid else { return done(id,"rejected","unavailable") }
            key(61, down:true)
            tapKey(51, .maskAlternate.union(CGEventFlags(rawValue:0x40)))
            key(61, down:false)
        } else {
            tapKey(36,.maskShift,toPid:pid)
        }
        dispatched(id); done(id,"dispatched")
    case "nav", "enter", "goBack", "undo":
        if cmd == "enter" { lastPhraseTap = nil }
        if cmd == "enter", focusedField()?.isSecure == true { return done(id, "rejected", "secure_input") }
        if let r = refuse() { return done(id, "rejected", r) }
        let codes: [String:CGKeyCode] = ["left":123,"right":124,"up":126,"down":125,"prevWord":123,"nextWord":124,"enter":36,"goBack":33,"undo":6]
        let name = cmd == "nav" ? (m["dir"] as? String ?? "") : cmd
        let n = cmd == "nav" ? (m["count"] as? Int ?? 0) : 1
        guard let code = codes[name], (1...6).contains(n), let pid = NSWorkspace.shared.frontmostApplication?.processIdentifier else { return done(id, "rejected", "internal") }
        let flags: CGEventFlags = name.hasSuffix("Word") ? .maskAlternate : (name == "goBack" || name == "undo" ? .maskCommand : [])
        simple { for _ in 0..<n { tapKey(code, flags, toPid: pid) } }
    case "paste": simple { tapKey(9, .maskCommand) }
    case "copy":
        if let r = refuse() { return done(id, "rejected", r) }
        if dryRun { return done(id, "rejected", "dry_run") }
        let n = NSPasteboard.general.changeCount
        tapKey(8, .maskCommand); dispatched(id)
        wait(500, { NSPasteboard.general.changeCount != n }) { done(id, $0 ? "confirmed" : "timeout", $0 ? nil : "nothing_copied") }
    case "deck": deckKey(id, m["op"] as? String ?? "", m["bundleIds"] as? [String] ?? [])
    case "hotkey":
        if m["key"] as? String == "rightalt+space" {
            guard m["phase"] == nil, held == nil else { return done(id, "rejected", "bad_hotkey") }
            simple {
                key(61, down: true)
                tapKey(49, .maskAlternate.union(CGEventFlags(rawValue: 0x40)))
                key(61, down: false)
            }
            return
        }
        guard let (c, f) = parseHotkey(m["key"] as? String ?? "") else { return done(id, "rejected", "bad_hotkey") }
        switch m["phase"] as? String {
        case "up": releaseHeld(); dispatched(id); done(id, "dispatched")
        case "down": simple { releaseHeld(); held = (c, f); key(c, f, down: true); heldTimer = Timer.scheduledTimer(withTimeInterval: 180, repeats: false) { _ in releaseHeld() } }
        default: simple { tapKey(c, f) }
        }
    case "lock":
        if locked { return done(id, "confirmed") }
        if let r = refuse(secureOk: true) { return done(id, "rejected", r) }
        if dryRun || onlyPid != nil { return done(id, "rejected", "dry_run") }
        tapKey(12, [.maskControl, .maskCommand]); dispatched(id)
        wait(3000, every: 30, { locked }) { done(id, $0 ? "confirmed" : "timeout", $0 ? nil : "no_confirm") }
    case "range":
        let r = deletionRange(m["text"] as? String ?? "", m["caret"] as? Int ?? 0, m["unit"] as? String ?? "")
        done(id, "ok", nil, ["start": r.location, "length": r.length])
    case "hotkeyValid":
        let s = m["key"] as? String ?? ""
        done(id, "ok", nil, ["valid": s == "rightalt+space" || parseHotkey(s) != nil])
    case "qr":
        guard let f = CIFilter(name: "CIQRCodeGenerator") else { return done(id, "rejected", "internal") }
        f.setValue(Data((m["text"] as? String ?? "").utf8), forKey: "inputMessage"); f.setValue("L", forKey: "inputCorrectionLevel")
        guard let img = f.outputImage, let cg = CIContext(options: [.useSoftwareRenderer: true]).createCGImage(img, from: img.extent) else { return done(id, "rejected", "internal") }
        let rep = NSBitmapImageRep(cgImage: cg)
        done(id, "ok", nil, ["rows": (0..<rep.pixelsHigh).map { y in (0..<rep.pixelsWide).map { (rep.colorAt(x: $0, y: y)?.brightnessComponent ?? 1) < 0.5 ? "1" : "0" }.joined() }])
    default: done(id, "rejected", "internal")
    }
}

func quit() -> Never { releaseHeld(); exit(0) }
let signals = [SIGTERM, SIGINT, SIGHUP].map { s -> DispatchSourceSignal in
    signal(s, SIG_IGN); let src = DispatchSource.makeSignalSource(signal: s, queue: .main); src.setEventHandler { quit() }; src.resume(); return src
}
Thread.detachNewThread {
    while let line = readLine() {
        guard let o = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? Obj else { continue }
        DispatchQueue.main.async { handle(o) }
    }
    DispatchQueue.main.async { quit() } // the service is gone: never leave a key held
}
emit(["event": "up"])
NSApplication.shared.setActivationPolicy(.prohibited)
NSApplication.shared.run()

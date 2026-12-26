// Read-only console probe for the supervised host tests. Prints one JSON line per line read on stdin.
// It posts no events and prints no window titles.
import AppKit
import Carbon

typealias Obj = [String: Any]
let sky = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_LAZY)
typealias ConnFn = @convention(c) () -> Int32
typealias SpacesFn = @convention(c) (Int32) -> Unmanaged<CFArray>?
let conn = unsafeBitCast(dlsym(sky, "CGSMainConnectionID"), to: ConnFn.self)
let copySpaces = unsafeBitCast(dlsym(sky, "CGSCopyManagedDisplaySpaces"), to: SpacesFn.self)

func sample() -> Obj {
    let session = CGSessionCopyCurrentDictionary() as? Obj ?? [:]
    let displays = copySpaces(conn())?.takeRetainedValue() as? [Obj] ?? []
    var ids: [Int] = [], current: [Int] = [], normal = true
    for d in displays {
        for s in d["Spaces"] as? [Obj] ?? [] where (s["type"] as? Int) == 0 { ids.append(s["ManagedSpaceID"] as? Int ?? 0) }
        let c = d["Current Space"] as? Obj ?? [:]
        current.append(c["ManagedSpaceID"] as? Int ?? 0); if (c["type"] as? Int) != 0 { normal = false }
    }
    let kinds: [(String, CGEventType)] = [("key", .keyDown), ("flags", .flagsChanged), ("move", .mouseMoved), ("drag", .leftMouseDragged), ("left", .leftMouseDown), ("right", .rightMouseDown), ("scroll", .scrollWheel)]
    var idle: Obj = [:], count: Obj = [:]
    for (n, t) in kinds {
        idle[n] = CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: t)
        count[n] = CGEventSource.counterForEventType(.hidSystemState, eventType: t)
    }
    let front = NSWorkspace.shared.frontmostApplication
    let info = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [Obj] ?? []
    // Window numbers, owners and pids only: enough to prove which window is on top.
    let windows = info.filter { ($0[kCGWindowLayer as String] as? Int) == 0 }.prefix(6).map { ["id": $0[kCGWindowNumber as String] ?? 0, "pid": $0[kCGWindowOwnerPID as String] ?? 0, "owner": $0[kCGWindowOwnerName as String] ?? ""] as Obj }
    return ["locked": session["CGSSessionScreenIsLocked"] as? Bool ?? false, "onConsole": session[kCGSessionOnConsoleKey as String] as? Bool ?? false,
            "displayAsleep": CGDisplayIsAsleep(CGMainDisplayID()) != 0, "secureInput": IsSecureEventInputEnabled(), "spaces": ids, "current": current, "normalSpace": normal, "displays": displays.count,
            "idle": idle, "count": count, "front": front?.bundleIdentifier ?? "", "frontPid": front?.processIdentifier ?? 0, "windows": Array(windows)]
}
setvbuf(stdout, nil, _IOLBF, 0)
Thread.detachNewThread {
    while readLine() != nil {
        DispatchQueue.main.async { if let d = try? JSONSerialization.data(withJSONObject: sample(), options: [.sortedKeys]) { print(String(data: d, encoding: .utf8)!) } }
    }
    DispatchQueue.main.async { exit(0) }
}
NSApplication.shared.setActivationPolicy(.prohibited)
NSApplication.shared.run()

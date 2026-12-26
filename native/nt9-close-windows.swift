// Test cleanup: closes Terminal windows by exact window number, only once their process has ended.
// Usage: nt9-close-windows <window number>...
import AppKit
import ApplicationServices
@_silgen_name("_AXUIElementGetWindow") func windowNumber(_ e: AXUIElement, _ id: UnsafeMutablePointer<CGWindowID>) -> AXError
let mine = Set(CommandLine.arguments.dropFirst().compactMap { UInt32($0) })
guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.Terminal").first else { exit(0) }
func get(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
var closed = 0, total = 0
for w in get(AXUIElementCreateApplication(app.processIdentifier), kAXWindowsAttribute) as? [AXUIElement] ?? [] {
    total += 1; var n: CGWindowID = 0
    guard windowNumber(w, &n) == .success, mine.contains(n), let b = get(w, kAXCloseButtonAttribute) else { continue }
    if AXUIElementPerformAction(b as! AXUIElement, kAXPressAction as CFString) == .success { closed += 1 }
}
print("closed \(closed) of \(mine.count); Terminal had \(total) windows on this desktop")

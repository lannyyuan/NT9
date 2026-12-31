import AppKit
import Foundation
#if NT9_M4
let home = FileManager.default.homeDirectoryForCurrentUser
let root = home.appendingPathComponent("work/NT9/.transfer/r5")
let node = home.appendingPathComponent("homebrew/bin/node")
let host = "mac-M4"
#else
let root = URL(fileURLWithPath:CommandLine.arguments[0]).deletingLastPathComponent().deletingLastPathComponent()
let node = root.appendingPathComponent("runtime/node")
let host = "Mac-Intel"
#endif
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let w = NSWindow(contentRect:NSRect(x:0,y:0,width:545,height:262),styleMask:[.titled,.closable],backing:.buffered,defer:false)
w.title = "NT9 · 添加手机 · " + host
w.level = .floating
w.hidesOnDeactivate = false
w.collectionBehavior = [.moveToActiveSpace,.fullScreenAuxiliary]
w.isReleasedWhenClosed = false
func label(_ y:Int,_ height:Int,_ size:CGFloat)->NSTextField{
 let a=NSTextField(labelWithString:"")
 a.frame=NSRect(x:4,y:y,width:537,height:height)
 a.font=NSFont.systemFont(ofSize:size,weight:.medium)
 a.alignment = .center
 w.contentView!.addSubview(a)
 return a
}
let title=label(205,34,21), code=label(108,86,62), hint=label(71,28,15)
code.font=NSFont.monospacedSystemFont(ofSize:62,weight:.bold)
code.textColor = .systemBlue
let button=NSButton(title:"换一个配对码",target:nil,action:nil)
button.frame=NSRect(x:157,y:19,width:230,height:38)
button.bezelStyle = .rounded
w.contentView!.addSubview(button)
func call(_ args:[String])->Data {
 let p=Process(), pipe=Pipe()
 p.currentDirectoryURL=root
 p.executableURL=node
 p.arguments=["bin/nt9.mjs"]+args
 p.standardOutput=pipe
 p.standardError=FileHandle.nullDevice
 do {try p.run()}catch{return Data()}
 let data=pipe.fileHandleForReading.readDataToEndOfFile()
 p.waitUntilExit()
 return p.terminationStatus==0 ? data : Data()
}
func request(_ args:[String])->[String:Any] {
 (try? JSONSerialization.jsonObject(with:call(args))) as? [String:Any] ?? [:]
}
final class Controller:NSObject, NSWindowDelegate, NSApplicationDelegate {
 var windowID="", check="", device="", done=false, expires=Date.distantPast
 func cancel() {
  if !windowID.isEmpty { _=call(["cancel-window",windowID]);windowID="" }
 }
 func windowWillClose(_ notification:Notification) { cancel();app.terminate(nil) }
 func applicationWillTerminate(_ notification:Notification) { cancel() }
 func retry(_ message:String) {
  windowID="";check=""
  title.stringValue=message
  code.stringValue="—"
  hint.stringValue="在手机上选择 " + host + "，再试一次"
  button.isEnabled=true;button.title="重新开始配对"
 }
 func newCode() {
  let r=request(["pair-window"])
  guard let id=r["window"] as? String, !id.isEmpty,
        let digits=r["code"] as? String, digits.range(of:"^[0-9]{4}$",options:.regularExpression) != nil,
        let ms=r["expires"] as? Double else {retry("请检查 NT9 服务或已有的配对请求");return}
  windowID=id;check="";expires=Date(timeIntervalSince1970:ms/1000)
  title.stringValue=(r["allowBLE"] as? Bool == true) ? "选择 " + host + " → 蓝牙，免输入配对" : "在手机上输入配对码"
  code.stringValue=digits
  button.title="换一个配对码";button.isEnabled=true
  countdown()
 }
 func countdown() {
  let left=max(0,Int(ceil(expires.timeIntervalSinceNow)))
  if left==0 {retry("配对码已过期");return}
  hint.stringValue="手动配对时输入上方 4 位数字   ·   " + String(format:"%d:%02d",left/60,left%60)
 }
 @objc func press() {
  if done {app.terminate(nil);return}
  if check.isEmpty {newCode();return}
  // Only approve the still-pending request for the number that was shown.
  let s=request(["status"])
  guard let pending=s["waiting"] as? [String:Any], pending["window"] as? String == windowID,
        pending["check"] as? String == check else {tick();return}
  let result=request(["confirm-window",windowID])
  guard let id=result["device"] as? String else {tick();return}
  device=id;windowID="";check="";expires=Date().addingTimeInterval(15)
  title.stringValue="已确认，等待手机连接"
  code.stringValue="…";hint.stringValue="无需再次输入配对码"
  button.isEnabled=false;button.title="连接中"
 }
 @objc func tick() {
  if done || (windowID.isEmpty && device.isEmpty) {return}
  let s=request(["status"])
  if !device.isEmpty {
   if s["activeId"] as? String == device, let route=s["transport"] as? String {
    title.stringValue="手机已连接"
    code.stringValue=route=="ble" ? "BLE" : route=="lan" ? "Wi-Fi" : "USB"
    hint.stringValue="可以关闭此窗口"
   }else if expires.timeIntervalSinceNow <= 0 {
    title.stringValue="配对已保存，手机尚未连上"
    code.stringValue="—";hint.stringValue="请在手机上重新连接，无需再次配对"
   }else{return}
   button.title="完成";button.isEnabled=true;done=true;return
  }
  if let pending=s["waiting"] as? [String:Any], pending["window"] as? String == windowID,
     let n=pending["check"] as? String {
   if check != n {
    check=n;code.stringValue=n;title.stringValue="请核对 NT9 上的 6 位数字"
    hint.stringValue="仅在本人发起且两端数字一致时允许连接，关闭窗口可拒绝"
    button.title="数字一致，允许连接";button.isEnabled=true
   }
   return
  }
  if s.isEmpty {
   if check.isEmpty {countdown()}
   return
  }
  guard s["pairWindow"] as? String == windowID else {
   retry(check.isEmpty ? "配对码已过期或失效" : "配对已取消或超时");return
  }
  countdown()
 }
}
let c=Controller()
app.delegate=c;w.delegate=c
button.target=c;button.action=#selector(Controller.press)
w.center()
w.makeKeyAndOrderFront(nil);w.orderFrontRegardless()
app.activate(ignoringOtherApps:true)
c.newCode()
Timer.scheduledTimer(timeInterval:1,target:c,selector:#selector(Controller.tick),userInfo:nil,repeats:true)
app.run()

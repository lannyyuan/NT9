// Select an input in Doubao only. No system audio changes, no screen coordinates.
import AppKit
import ApplicationServices
let appID = "com.bytedance.inputmethod.doubaoime.settings"
let appURL = URL(fileURLWithPath:"/Library/Input Methods/DoubaoIme.app/Contents/Applications/DoubaoImeSettings.app")
func attr(_ e:AXUIElement,_ k:String)->CFTypeRef? { var v:CFTypeRef?;AXUIElementCopyAttributeValue(e,k as CFString,&v);return v }
func kids(_ e:AXUIElement)->[AXUIElement]{attr(e,"AXChildren") as? [AXUIElement] ?? []}
func role(_ e:AXUIElement)->String{attr(e,"AXRole") as? String ?? ""}
func name(_ e:AXUIElement)->String {
 for k in ["AXTitle","AXDescription","AXValue","AXIdentifier"] { if let s=attr(e,k) as? String,!s.isEmpty{return s} }
 return ""
}
func find(_ e:AXUIElement,_ test:(AXUIElement)->Bool)->AXUIElement?{
 if test(e){return e}
 for c in kids(e){if let a=find(c,test){return a}}
 return nil
}
func press(_ e:AXUIElement){ _=AXUIElementPerformAction(e,kAXPressAction as CFString);usleep(160000) }
func waitFor<T>(_ f:()->T?)->T?{for _ in 0..<24 { if let v=f(){return v}; usleep(70000) };return nil}
func key(_ s:String)->String{s.hasPrefix("自动检测") ? "@auto" : s}
let target="BlackHole 2ch"
func route(_ phone:Bool,_ file:URL)->Bool{
 let old=try? String(contentsOf:file,encoding:.utf8)
 guard AXIsProcessTrusted(),FileManager.default.fileExists(atPath:appURL.path) else{return false}
 let front=NSWorkspace.shared.frontmostApplication
 let existing=NSRunningApplication.runningApplications(withBundleIdentifier:appID).first
 let hadWindow=existing.map{kids(AXUIElementCreateApplication($0.processIdentifier)).contains{role($0)=="AXWindow"}} ?? false
 if !hadWindow{
  let p=Process();p.executableURL=URL(fileURLWithPath:"/usr/bin/open");p.arguments=["-g",appURL.path]
  do{try p.run();p.waitUntilExit()}catch{return false}
 }
 guard let win=waitFor({()->AXUIElement? in
  guard let a=NSRunningApplication.runningApplications(withBundleIdentifier:appID).first else{return nil}
  return kids(AXUIElementCreateApplication(a.processIdentifier)).first{role($0)=="AXWindow"}
 }) else{return false}
 defer{
  if !hadWindow,let b=attr(win,"AXCloseButton"){press(b as! AXUIElement)}
  if NSWorkspace.shared.frontmostApplication?.bundleIdentifier==appID { front?.activate(options:[]) }
 }
 func picker()->AXUIElement?{
  guard let area=find(win,{role($0)=="AXScrollArea" && kids($0).contains{name($0)=="麦克风选择"}}) else{return nil}
  let items=kids(area)
  guard let i=items.firstIndex(where:{name($0)=="麦克风选择"}),i+1<items.count,role(items[i+1])=="AXButton" else{return nil}
  return items[i+1]
 }
 if picker()==nil,let tab=find(win,{role($0)=="AXButton" && name($0)=="语音输入"}){press(tab)}
 guard let button=waitFor(picker) else{return false}
 let current=key(name(button))
 guard !current.isEmpty else{return false}
 // A preselected loopback has no physical restore point. Use Doubao's
 // automatic input in that case, without changing the system input.
 if phone && current==target{
  if old==nil {do{try "@auto".write(to:file,atomically:true,encoding:.utf8)}catch{return false}}
  return true
 }
 if !phone && current != target {try? FileManager.default.removeItem(at:file);return true}
 let next=phone ? target : (old.flatMap{ $0.isEmpty || $0==target ? nil : $0 } ?? "@auto")
 press(button)
 // Monterey exposes the picker as siblings of its title in the window.
 // Newer macOS groups the same controls. Search only inside the picker
 // so that the main settings button can never match a device.
 func options()->(AXUIElement,[AXUIElement])?{
  guard let dialog=find(win,{e in
   ["AXWindow","AXGroup","AXSheet"].contains(role(e)) && kids(e).contains{name($0)=="选择麦克风"}
  }) else{return nil}
  let elements=kids(dialog)
  guard let i=elements.firstIndex(where:{name($0)=="选择麦克风"}) else{return nil}
  return (dialog,Array(elements.dropFirst(i+1)))
 }
 guard let (modal,item)=waitFor({()->(AXUIElement,AXUIElement)? in
  guard let (dialog,rows)=options() else{return nil}
  for row in rows {
   if let button=find(row,{role($0)=="AXButton" && key(name($0))==next}){return (dialog,button)}
  }
  return nil
 }) else{return false}
 defer{
  if role(modal)=="AXGroup",let x=kids(modal).first(where:{role($0)=="AXButton" && name($0).isEmpty}){press(x)}
 }
 if phone { do{try current.write(to:file,atomically:true,encoding:.utf8)}catch{return false} }
 press(item)
 guard waitFor({picker().flatMap{key(name($0))==next ? true:nil}})==true else{return false}
 if !phone{try? FileManager.default.removeItem(at:file)}
 return true
}
guard CommandLine.arguments.count==3,["phone","mac"].contains(CommandLine.arguments[1]) else{exit(2)}
exit(route(CommandLine.arguments[1]=="phone", URL(fileURLWithPath:CommandLine.arguments[2])) ? 0:1)

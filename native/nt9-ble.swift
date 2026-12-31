import Foundation
import AppKit
import CoreBluetooth

// Only encrypted notifications and writes. No file/HTTP operations.
let serviceID = CBUUID(string:"7a2b1100-85fe-43a9-bbc4-1e1917499431")
let rxID = CBUUID(string:"7a2b1101-85fe-43a9-bbc4-1e1917499431")
let txID = CBUUID(string:"7a2b1102-85fe-43a9-bbc4-1e1917499431")
func emit(_ line:String) { FileHandle.standardOutput.write(Data((line+"\n").utf8)) }
final class Bridge: NSObject, CBPeripheralManagerDelegate {
 var manager: CBPeripheralManager!
 var tx: CBMutableCharacteristic!
 var owner: CBCentral?
 var session = ""
 var incoming=Data(), queue=Data()
 func start() {
  if #available(macOS 11, *) {
   switch CBManager.authorization {
   case .notDetermined: emit("state awaiting-permission")
   case .denied,.restricted: emit("state permission-denied")
   default: emit("state initializing")
   }
  }
  manager=CBPeripheralManager(delegate:self, queue:.main)}
 func reset(){
  if owner != nil {emit("down "+session)}
  owner=nil; queue.removeAll(); incoming.removeAll()
 }
 func peripheralManagerDidUpdateState(_ p: CBPeripheralManager) {
  reset()
  guard p.state == .poweredOn else {emit("state unavailable-\(p.state.rawValue)");return}
  emit("state adding-service"); p.removeAllServices()
  let s=CBMutableService(type:serviceID,primary:true)
  let rx=CBMutableCharacteristic(type:rxID,properties:[.write,.writeWithoutResponse],value:nil,permissions:[.writeEncryptionRequired])
  tx=CBMutableCharacteristic(type:txID,properties:[.notifyEncryptionRequired,.notify],value:nil,permissions:[])
  s.characteristics=[rx,tx]; p.add(s)
 }
 func peripheralManager(_ p:CBPeripheralManager,didAdd service:CBService,error:Error?){
  guard error == nil else {emit("state service-error");return}
  let localName = Bundle.main.object(forInfoDictionaryKey: "NT9BLEName") as? String ?? "NT9"
  emit("state publishing"); p.startAdvertising([CBAdvertisementDataLocalNameKey:localName, CBAdvertisementDataServiceUUIDsKey:[serviceID]])
 }
 func peripheralManagerDidStartAdvertising(_ p:CBPeripheralManager,error:Error?){emit(error == nil ? "state advertising" : "state advertise-error")}
 func peripheralManager(_ p:CBPeripheralManager,central:CBCentral,didUnsubscribeFrom characteristic:CBCharacteristic){
  if central.identifier == owner?.identifier {reset()}
 }
 func peripheralManager(_ p:CBPeripheralManager,didReceiveWrite requests:[CBATTRequest]){
  guard let r=requests.first else{return}
  // Validate the complete encrypted write batch before forwarding any frame.
  guard requests.count<=64,requests.allSatisfy({ w in
         w.offset==0 && w.characteristic.uuid==rxID && w.central.identifier==r.central.identifier
           && w.value != nil && (w.value?.count ?? 0)<=512
        }),let data=r.value,tx.subscribedCentrals?.contains(where:{$0.identifier==r.central.identifier})==true,
        owner==nil || owner?.identifier==r.central.identifier else {p.respond(to:r,withResult:.writeNotPermitted);return}
  if owner==nil {
   guard requests.count==1,data==Data("NT9/1\n".utf8) else {p.respond(to:r,withResult:.invalidPdu);return}
   owner=r.central;session=UUID().uuidString;emit("up "+session)
  }else{
   var lines=[Data]()
   for w in requests {
    guard let part=w.value else {p.respond(to:r,withResult:.invalidPdu);return}
    incoming.append(part)
    while let i=incoming.firstIndex(of:10){
     if incoming.distance(from:incoming.startIndex,to:i)>2048 {
      reset();p.respond(to:r,withResult:.invalidAttributeValueLength);return
     }
     lines.append(incoming.prefix(upTo:i))
     incoming.removeSubrange(...i)
    }
    if incoming.count>2048 {reset();p.respond(to:r,withResult:.invalidAttributeValueLength);return}
   }
   for line in lines {emit("rx "+session+" "+line.base64EncodedString())}
  }
  p.respond(to:r,withResult:.success)
 }
 func send(_ line:String){
  let a=line.split(separator:" ")
  guard a.count==2,String(a[0])==session,owner != nil else{return}
  if a[1]=="close" {reset();return}
  guard let d=Data(base64Encoded:String(a[1])),queue.count+d.count<65536 else{reset();return}
  queue.append(d);queue.append(10);flush()
 }
 func flush(){
  guard let c=owner,c.maximumUpdateValueLength>0 else{return}
  while !queue.isEmpty {
   let part=Data(queue.prefix(c.maximumUpdateValueLength))
   if !manager.updateValue(part,for:tx,onSubscribedCentrals:[c]) {return}
   queue.removeFirst(part.count)
  }
 }
 func peripheralManagerIsReady(toUpdateSubscribers p:CBPeripheralManager){flush()}
}
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let bridge=Bridge()
bridge.start()
DispatchQueue.global().async{
 while let text=readLine(){ DispatchQueue.main.async{bridge.send(text)} }
 exit(0)
}
app.run()

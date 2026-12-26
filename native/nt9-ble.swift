import Foundation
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
  let rx=CBMutableCharacteristic(type:rxID,properties:[.write],value:nil,permissions:[.writeEncryptionRequired])
  tx=CBMutableCharacteristic(type:txID,properties:[.notifyEncryptionRequired,.notify],value:nil,permissions:[])
  s.characteristics=[rx,tx]; p.add(s)
 }
 func peripheralManager(_ p:CBPeripheralManager,didAdd service:CBService,error:Error?){
  guard error == nil else {emit("state service-error");return}
  emit("state publishing"); p.startAdvertising([CBAdvertisementDataLocalNameKey:"NT9", CBAdvertisementDataServiceUUIDsKey:[serviceID]])
 }
 func peripheralManagerDidStartAdvertising(_ p:CBPeripheralManager,error:Error?){emit(error == nil ? "state advertising" : "state advertise-error")}
 func peripheralManager(_ p:CBPeripheralManager,central:CBCentral,didUnsubscribeFrom characteristic:CBCharacteristic){
  if central.identifier == owner?.identifier {reset()}
 }
 func peripheralManager(_ p:CBPeripheralManager,didReceiveWrite requests:[CBATTRequest]){
  guard let r=requests.first else{return}
  guard requests.count==1,r.offset==0,r.characteristic.uuid==rxID,let data=r.value,
        tx.subscribedCentrals?.contains(where:{$0.identifier==r.central.identifier})==true,
        owner==nil || owner?.identifier==r.central.identifier else {p.respond(to:r,withResult:.writeNotPermitted);return}
  if owner==nil {
   guard data==Data("NT9/1\n".utf8) else {p.respond(to:r,withResult:.invalidPdu);return}
   owner=r.central;session=UUID().uuidString;emit("up "+session)
  }else{
   incoming.append(data)
   if incoming.count>2049 {reset();p.respond(to:r,withResult:.invalidAttributeValueLength);return}
   while let i=incoming.firstIndex(of:10){
    emit("rx "+session+" "+incoming.prefix(upTo:i).base64EncodedString())
    incoming.removeSubrange(...i)
   }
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
let bridge=Bridge()
bridge.start()
DispatchQueue.global().async{
 while let text=readLine(){ DispatchQueue.main.async{bridge.send(text)} }
 exit(0)
}
RunLoop.main.run()

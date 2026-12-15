import Foundation
import CoreBluetooth

let dir = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Caches/local.g2workout.polar")
try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
let file=dir.appendingPathComponent("latest.json")
func status(_ state:String,_ bpm:Int=0) {
 let data:[String:Any] = ["state":state,"bpm":bpm,"ts":Int(Date().timeIntervalSince1970*1000)]
 try? JSONSerialization.data(withJSONObject:data).write(to:file,options:.atomic)
}
let service=CBUUID(string:"180D"),measurement=CBUUID(string:"2A37")
final class Polar:NSObject,CBCentralManagerDelegate,CBPeripheralDelegate {
 var manager:CBCentralManager!
 var watch:CBPeripheral?
 var last=Date()
 var state="starting"
 func change(_ value:String){state=value;status(value);last=Date()}
 func start(){
 change("starting")
 manager=CBCentralManager(delegate:self,queue:.main)
 Timer.scheduledTimer(withTimeInterval:3,repeats:true){[weak self] _ in
 guard let self else{return}
 if let p=self.watch {
 if Date().timeIntervalSince(self.last)>15 {self.change("retry");self.manager.cancelPeripheralConnection(p)}
 }else{status(self.state)}
 }
 }
 func centralManagerDidUpdateState(_ central:CBCentralManager){
 switch central.state{
 case .poweredOn:scan()
 case .unauthorized:watch=nil;change("permission")
 case .poweredOff:watch=nil;change("off")
 default:watch=nil;change("waiting")
 }
 }
 func scan(){
 guard manager.state == .poweredOn else{return}
 watch=nil;change("scanning")
 manager.scanForPeripherals(withServices:[service],options:nil)
 }
 func centralManager(_ c:CBCentralManager,didDiscover p:CBPeripheral,advertisementData ad:[String:Any],rssi RSSI:NSNumber){
 guard watch==nil else{return}
 let names=[ad[CBAdvertisementDataLocalNameKey] as? String,p.name].compactMap{$0}.joined(separator:" ").lowercased()
 guard names.contains("vantage v3") || names.contains("polar v3") else{
 if names.contains("polar"){change("polar-other")}
 return
 }
 c.stopScan();watch=p;p.delegate=self;change("pairing");c.connect(p,options:nil)
 }
 func centralManager(_ c:CBCentralManager,didConnect p:CBPeripheral){change("connected");p.discoverServices([service])}
 func centralManager(_ c:CBCentralManager,didFailToConnect p:CBPeripheral,error:Error?){scan()}
 func centralManager(_ c:CBCentralManager,didDisconnectPeripheral p:CBPeripheral,error:Error?){scan()}
 func peripheral(_ p:CBPeripheral,didDiscoverServices error:Error?){
 guard let hr=p.services?.first(where:{$0.uuid==service}) else{manager.cancelPeripheralConnection(p);return}
 p.discoverCharacteristics([measurement],for:hr)
 }
 func peripheral(_ p:CBPeripheral,didDiscoverCharacteristicsFor s:CBService,error:Error?){
 guard let ch=s.characteristics?.first(where:{$0.uuid==measurement}) else{manager.cancelPeripheralConnection(p);return}
 p.setNotifyValue(true,for:ch)
 }
 func peripheral(_ p:CBPeripheral,didUpdateNotificationStateFor ch:CBCharacteristic,error:Error?){
 if error != nil || !ch.isNotifying {manager.cancelPeripheralConnection(p)} else {change("subscribed")}
 }
 func peripheral(_ p:CBPeripheral,didUpdateValueFor ch:CBCharacteristic,error:Error?){
 guard p==watch,ch.uuid==measurement,error==nil,let data=ch.value,let bpm=heartRate(Array(data)) else{return}
 last=Date();status("live",bpm)
 }
}
let receiver=Polar()
receiver.start()
RunLoop.main.run()

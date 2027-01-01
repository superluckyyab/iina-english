import Foundation
let args=CommandLine.arguments
guard args.count==3 else {exit(1)}
let source=URL(fileURLWithPath:args[1]),target=URL(fileURLWithPath:args[2])
guard source.lastPathComponent==target.lastPathComponent,target.path.hasSuffix(".study.json") else {exit(2)}
let data=try Data(contentsOf:source)
if FileManager.default.fileExists(atPath:target.path){
 func owner(_ d:Data)throws->String?{(try JSONSerialization.jsonObject(with:d) as? [String:Any])?["studyOwner"] as? String}
 guard let token=try owner(data),token == (try owner(Data(contentsOf:target))) else {exit(3)}
 try data.write(to:target,options:.atomic)
}else{try data.write(to:target,options:.withoutOverwriting)}

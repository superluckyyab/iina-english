import AppKit
import AVFoundation
import Vision
let a = CommandLine.arguments
let asset = AVURLAsset(url:URL(fileURLWithPath:a[1]))
let gen = AVAssetImageGenerator(asset:asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = CMTime(seconds:0.02,preferredTimescale:600)
gen.requestedTimeToleranceAfter = gen.requestedTimeToleranceBefore
let boxes = try JSONDecoder().decode([[Double]].self,from:Data(a[2].utf8))
func crops(_ time:Double) throws -> [CGImage] {
 #if HOSTFF
 guard let im = copyHostFrame(a[1],time) else {exit(2)}
 #else
 let im = try gen.copyCGImage(at:CMTime(seconds:time,preferredTimescale:600),actualTime:nil)
 #endif
 let w = Double(im.width), h = Double(im.height)
 return boxes.compactMap { b in im.cropping(to:CGRect(x:b[0]*w,y:b[1]*h,width:b[2]*w,height:b[3]*h)) }
}
func sharpness(_ im:CGImage,_ b:CGRect)->Double {
 let r=CGRect(x:b.minX*CGFloat(im.width),y:(1-b.maxY)*CGFloat(im.height),width:b.width*CGFloat(im.width),height:b.height*CGFloat(im.height))
 guard let crop=im.cropping(to:r) else {return 0}
 let w=min(800,crop.width),h=min(100,crop.height)
 guard w>2,h>2,let ctx=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:w,space:CGColorSpaceCreateDeviceGray(),bitmapInfo:0),let data=ctx.data else {return 0}
 ctx.draw(crop,in:CGRect(x:0,y:0,width:w,height:h))
 let p=data.assumingMemoryBound(to:UInt8.self)
 var total=0
 for i in w..<(w*(h-1)) {
 let d=4*Int(p[i])-Int(p[i-1])-Int(p[i+1])-Int(p[i-w])-Int(p[i+w])
 total += d*d
 }
 return min(1,Double(total)/Double(w*h)/8000)
}
func scan(_ im: CGImage) throws -> [[String:Any]] {
 let request = VNRecognizeTextRequest()
 request.recognitionLanguages = ["zh-Hans","en-US"]
 request.minimumTextHeight = 0.014
 let handler = VNImageRequestHandler(cgImage:im)
 try? handler.perform([request])
 var lines = [[String:Any]]()
 var found = [CGRect]()
 func add(_ b:CGRect,_ text:VNRecognizedText?) {
 guard abs(b.midX-0.5)<0.24,b.height>=0.014,b.height<=0.14 else {return}
 let rect=CGRect(x:b.minX*CGFloat(im.width),y:(1-b.maxY)*CGFloat(im.height),width:b.width*CGFloat(im.width),height:b.height*CGFloat(im.height))
 guard let crop=im.cropping(to:rect),let ctx=CGContext(data:nil,width:48,height:8,bitsPerComponent:8,bytesPerRow:48,space:CGColorSpaceCreateDeviceGray(),bitmapInfo:0),let data=ctx.data else {return}
 ctx.interpolationQuality = .high
 ctx.draw(crop,in:CGRect(x:0,y:0,width:48,height:8))
 let p=data.assumingMemoryBound(to:UInt8.self)
 var edges=[Int]()
 for x in 0..<48 {
 var sum=0
 for y in 1..<8 {sum += abs(Int(p[x+48*y])-Int(p[x+48*(y-1)]))}
 edges.append(sum)
 }
 found.append(b)
 lines.append(["s":text?.string ?? "","q":text?.confidence ?? 0,"sharp":sharpness(im,b),"edges":edges,"r":[b.minX,1-b.maxY,b.width,b.height]])
 }
 for obs in request.results ?? [] {add(obs.boundingBox,obs.topCandidates(1).first)}
 if found.count<2 {
 let detect=VNDetectTextRectanglesRequest()
 try handler.perform([detect])
 for obs in detect.results ?? [] {
 let b=obs.boundingBox
 if !found.contains(where:{abs($0.midY-b.midY)<max($0.height,b.height)*0.65}) {add(b,nil)}
 }
 }
 return lines
}

let start = Double(a[3])!
#if !HOSTFF
guard asset.isPlayable else {exit(2)}
#endif
if a.count == 5 {
 let parts = try crops(start)
 guard !parts.isEmpty else {exit(2)}
 let w = parts.map{$0.width}.max()!, h = parts.reduce(0){$0+$1.height}
 let ctx = CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
 var y = h
 for p in parts { y -= p.height; ctx.draw(p,in:CGRect(x:(w-p.width)/2,y:y,width:p.width,height:p.height)) }
 let data = NSBitmapImageRep(cgImage:ctx.makeImage()!).representation(using:.jpeg,properties:[.compressionFactor:0.9])!
 try data.base64EncodedString().write(toFile:a[4],atomically:true,encoding:.utf8)
} else {
 var result = [[String:Any]]()
 for t in stride(from:start,to:Double(a[5])!,by:a.count>6 ? 0.25:0.6) {
 try autoreleasepool {
 if a.count>6 {
 let im = try crops(t)[0]
 result.append(["t":t,"lines":try scan(im)])
 return
 }
 var words = [String]()
 for im in try crops(t) {
 let req = VNRecognizeTextRequest()
 req.recognitionLanguages = ["en-US"]
 try VNImageRequestHandler(cgImage:im).perform([req])
 words += (req.results ?? []).compactMap{$0.topCandidates(1).first?.string}
 }
 result.append(["t":t,"s":words.joined(separator:" ")])
 }
 }
 try JSONSerialization.data(withJSONObject:result).write(to:URL(fileURLWithPath:a[4]))
}

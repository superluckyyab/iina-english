import Foundation
import CoreGraphics

struct StudyMask: Codable, Identifiable {
  var id = UUID()
  var name: String
  var tag = ""
  var enabled = true
  var locked = false
  // Unit coordinates measured from the upper left of the decoded picture.
  var rect = CGRect(x: 0.12, y: 0.78, width: 0.76, height: 0.09)

  mutating func drag(from r: CGRect, dx: CGFloat, dy: CGFloat, resize: Bool) {
    guard !locked else { return }
    if resize {
      rect.size = CGSize(width: min(1-r.minX, max(0.04, r.width+dx)),
                         height: min(1-r.minY, max(0.02, r.height+dy)))
    } else {
      rect.origin = CGPoint(x: min(1-r.width, max(0, r.minX+dx)),
                            y: min(1-r.height, max(0, r.minY+dy)))
    }
  }

  func pixels(in size: CGSize) -> CGRect {
    CGRect(x: rect.minX*size.width, y: rect.minY*size.height,
           width: rect.width*size.width, height: rect.height*size.height)
  }
}

struct StudyClip: Codable, Identifiable {
  var id = UUID()
  let start: Double
  let end: Double
  let text: String
  let source: String
}

struct StudyBook: Codable {
  var masks = [StudyMask]()
  var source: UUID?
  var clips = [StudyClip]()
  var anchor: Double?

  mutating func finish(at time: Double, text: String, source: String) -> StudyClip? {
    guard let start = anchor, start >= 0, time.isFinite, time > start else { return nil }
    let clip = StudyClip(start: start, end: time, text: text, source: source)
    clips.append(clip)
    anchor = time
    return clip
  }
}

struct StudyCue {
  let start: Double
  let end: Double
  let text: String

  static func current(_ cues: [StudyCue], at time: Double) -> Int? {
    var lo = 0, hi = cues.count
    while lo < hi {
      let mid = (lo+hi)/2
      if cues[mid].start <= time { lo = mid+1 } else { hi = mid }
    }
    return lo > 0 && time < cues[lo-1].end ? lo-1 : nil
  }
}

/// mpv reports device pixels and signed margins (negative when zoomed).
enum StudyGeometry {
  static func picture(in bounds: CGSize, dimensions d: [String: NSNumber]) -> CGRect {
    func v(_ key: String) -> CGFloat { CGFloat(d[key]?.doubleValue ?? 0) }
    let w = v("w"), h = v("h")
    guard w > 0, h > 0 else { return .zero }
    let x = bounds.width/w, y = bounds.height/h
    return CGRect(x: v("ml")*x, y: v("mt")*y, width: (w-v("ml")-v("mr"))*x,
                  height: (h-v("mt")-v("mb"))*y)
  }
}

import Foundation
import CoreGraphics

var book = StudyBook()
func finish(_ end: Double) -> StudyClip? {
  book.finish(at: end, text: "test", source: "English")
}
assert(finish(1) == nil)
book.anchor = 1
assert(finish(3)?.start == 1)
assert(finish(3) == nil && finish(2) == nil && finish(.infinity) == nil)
assert(finish(5)?.start == 3 && book.anchor == 5)
book.anchor = 9
assert(finish(10)?.start == 9 && book.clips.count == 3)
var mask = StudyMask(name: "English")
mask.rect = CGRect(x: 0.25, y: 0.75, width: 0.5, height: 0.125)
let origin = mask.rect
assert(mask.pixels(in: CGSize(width: 1920, height: 1080)) == CGRect(x: 480, y: 810, width: 960, height: 135))
mask.locked = true
for resize in [true, false] {
  mask.drag(from: origin, dx: 1, dy: 1, resize: resize)
  mask.resize(from: origin, dx: 1, dy: 1, edges: [.top, .left])
  assert(mask.rect == origin)
}
mask.locked = false
mask.drag(from: origin, dx: -1, dy: 2, resize: false)
assert(mask.rect.minX == 0 && mask.rect.maxY == 1)
mask.drag(from: mask.rect, dx: 2, dy: -1, resize: true)
assert(mask.rect.width == 1 && mask.rect.height == 0.02)
// Edge handles resize only one axis; corners resize both.
func eq(_ a: CGFloat, _ b: CGFloat) -> Bool { abs(a - b) < 1e-9 }
mask.rect = origin
mask.resize(from: origin, dx: 0.2, dy: 0.5, edges: .left)
assert(eq(mask.rect.minX, 0.45) && eq(mask.rect.width, 0.3) && eq(mask.rect.minY, 0.75) && eq(mask.rect.height, 0.125))
mask.resize(from: origin, dx: -0.5, dy: 0.1, edges: .top)
assert(eq(mask.rect.minY, 0.85) && eq(mask.rect.height, 0.025) && eq(mask.rect.width, 0.5))
mask.resize(from: origin, dx: 0.2, dy: -0.3, edges: [.right, .top])
assert(eq(mask.rect.width, 0.7) && eq(mask.rect.minY, 0.45) && eq(mask.rect.height, 0.425))
mask.resize(from: CGRect(x: 0.9, y: 0, width: 0.5, height: 0.5), dx: 5, dy: 5, edges: [.right, .bottom])
assert(mask.rect.maxX == 1 && mask.rect.maxY == 1)
book.masks = [mask]
book.shot = .mask(mask.id)
let restored = try JSONDecoder().decode(StudyBook.self, from: JSONEncoder().encode(book))
assert(restored.shot == .mask(mask.id) && restored.clips.last?.end == 10 && restored.anchor == 10)
// Books written by the previous build keep their single-mask source.
let legacy = "{\"masks\":[],\"clips\":[],\"source\":\"\(mask.id.uuidString)\"}".data(using: .utf8)!
let old = try JSONDecoder().decode(StudyBook.self, from: legacy)
assert(old.shot == .mask(mask.id))
let legacyNull = "{\"masks\":[],\"clips\":[],\"source\":null}".data(using: .utf8)!
let nullShot = try JSONDecoder().decode(StudyBook.self, from: legacyNull).shot
assert(nullShot == .timeOnly)
let freshShot = try JSONDecoder().decode(StudyBook.self, from: "{\"masks\":[]}".data(using: .utf8)!).shot
assert(freshShot == .all)
for shot in [StudyShot.all, .mask(mask.id), .timeOnly] {
  var b = StudyBook()
  b.shot = shot
  let back = try JSONDecoder().decode(StudyBook.self, from: JSONEncoder().encode(b))
  assert(back.shot == shot)
}
let cues = [StudyCue(start: 1, end: 3, text: "first"), StudyCue(start: 3, end: 4, text: "second")]
assert(StudyCue.current(cues, at: 0) == nil)
assert(StudyCue.current(cues, at: 1) == 0)
assert(StudyCue.current(cues, at: 3) == 1)
assert(StudyCue.current(cues, at: 4) == nil)
print("Passed segment chaining, boundaries, mask geometry, lock, persistence and cue selection")
// OCR observations -> replay segments: text on, text changes, text off.
var seg = StudySegmenter()
assert(seg.feed(time: 0.4, displayText: "Hello world") == nil)
assert(seg.feed(time: 0.8, displayText: "Hello world") == nil)
assert(seg.feed(time: 1.2, displayText: "Hello wor1d") == nil)  // OCR noise, same line
let first = seg.feed(time: 1.6, displayText: "Next line")
assert(first?.text == "Hello world" && first?.start == 0.4 && first?.end == 1.6)
assert(seg.feed(time: 2.0, displayText: "Next line") == nil)
let second = seg.feed(time: 2.4, displayText: "")             // subtitle gone
assert(second?.text == "Next line" && second?.end == 2.4)
seg.feed(time: 9.0, displayText: "Flash")
assert(seg.feed(time: 9.4, displayText: "") == nil)          // too short, dropped
assert(seg.segments.count == 2)
seg.feed(time: 10.0, displayText: "Tail")
assert(seg.finish(at: 12.0)?.end == 12.0)
let merged = StudySegmenter.merged([
  .init(start: 0, end: 1, text: "same", shotAt: 0),
  .init(start: 1.2, end: 2, text: "same!", shotAt: 1.2),
  .init(start: 3, end: 4, text: "other", shotAt: 3)])
assert(merged.count == 2 && merged[0].end == 2 && merged[0].shotAt == 0)
print("Passed edge resize, shot source migration, OCR segmentation and merging")
let size = CGSize(width: 1000, height: 800)
let letterbox = StudyGeometry.picture(in: size, dimensions: ["w": 2000, "h": 1600, "mt": 200, "mb": 200])
assert(letterbox == CGRect(x: 0, y: 100, width: 1000, height: 600))
let zoom = StudyGeometry.picture(in: size, dimensions: ["w": 1000, "h": 800, "ml": -100, "mr": -100])
assert(zoom == CGRect(x: -100, y: 0, width: 1200, height: 800))
print("Passed Retina letterboxing and negative zoom margins")

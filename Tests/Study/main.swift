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
  assert(mask.rect == origin)
}
mask.locked = false
mask.drag(from: origin, dx: -1, dy: 2, resize: false)
assert(mask.rect.minX == 0 && mask.rect.maxY == 1)
mask.drag(from: mask.rect, dx: 2, dy: -1, resize: true)
assert(mask.rect.width == 1 && mask.rect.height == 0.02)
book.masks = [mask]
book.source = mask.id
let restored = try JSONDecoder().decode(StudyBook.self, from: JSONEncoder().encode(book))
assert(restored.source == mask.id && restored.clips.last?.end == 10 && restored.anchor == 10)
let cues = [StudyCue(start: 1, end: 3, text: "first"), StudyCue(start: 3, end: 4, text: "second")]
assert(StudyCue.current(cues, at: 0) == nil)
assert(StudyCue.current(cues, at: 1) == 0)
assert(StudyCue.current(cues, at: 3) == 1)
assert(StudyCue.current(cues, at: 4) == nil)
print("Passed segment chaining, boundaries, mask geometry, lock, persistence and cue selection")
let size = CGSize(width: 1000, height: 800)
let letterbox = StudyGeometry.picture(in: size, dimensions: ["w": 2000, "h": 1600, "mt": 200, "mb": 200])
assert(letterbox == CGRect(x: 0, y: 100, width: 1000, height: 600))
let zoom = StudyGeometry.picture(in: size, dimensions: ["w": 1000, "h": 800, "ml": -100, "mr": -100])
assert(zoom == CGRect(x: -100, y: 0, width: 1200, height: 800))
print("Passed Retina letterboxing and negative zoom margins")

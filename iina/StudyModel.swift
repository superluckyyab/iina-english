import Foundation
import CoreGraphics

struct StudyMask: Codable, Identifiable {
  var id = UUID()
  var name: String
  var tag = ""
  var enabled = true
  var locked = false
  // Unit coordinates measured from the upper left of the decoded picture.
  // Default height covers a single subtitle line; drag any edge or corner to resize.
  var rect = CGRect(x: 0.12, y: 0.82, width: 0.76, height: 0.06)

  struct Edges: OptionSet {
    let rawValue: Int
    static let left = Edges(rawValue: 1)
    static let right = Edges(rawValue: 2)
    static let top = Edges(rawValue: 4)
    static let bottom = Edges(rawValue: 8)
  }

  static let minWidth: CGFloat = 0.04
  static let minHeight: CGFloat = 0.02

  mutating func drag(from r: CGRect, dx: CGFloat, dy: CGFloat, resize: Bool) {
    if resize { self.resize(from: r, dx: dx, dy: dy, edges: [.right, .bottom]) }
    else { move(from: r, dx: dx, dy: dy) }
  }

  mutating func move(from r: CGRect, dx: CGFloat, dy: CGFloat) {
    guard !locked else { return }
    rect.origin = CGPoint(x: min(1-r.width, max(0, r.minX+dx)),
                          y: min(1-r.height, max(0, r.minY+dy)))
  }

  /// Resize by dragging the given edges; corners pass two edges at once.
  mutating func resize(from r: CGRect, dx: CGFloat, dy: CGFloat, edges: Edges) {
    guard !locked, !edges.isEmpty else { return }
    var rect = r
    if edges.contains(.right) { rect.size.width = r.width + dx }
    if edges.contains(.left) {
      let minX = min(r.maxX - StudyMask.minWidth, max(0, r.minX + dx))
      rect.size.width = r.maxX - minX
      rect.origin.x = minX
    }
    if edges.contains(.bottom) { rect.size.height = r.height + dy }
    if edges.contains(.top) {
      let minY = min(r.maxY - StudyMask.minHeight, max(0, r.minY + dy))
      rect.size.height = r.maxY - minY
      rect.origin.y = minY
    }
    rect.size.width = min(1 - rect.minX, max(StudyMask.minWidth, rect.size.width))
    rect.size.height = min(1 - rect.minY, max(StudyMask.minHeight, rect.size.height))
    self.rect = rect
  }

  func pixels(in size: CGSize) -> CGRect {
    CGRect(x: rect.minX*size.width, y: rect.minY*size.height,
           width: rect.width*size.width, height: rect.height*size.height)
  }

  func sizeText(in size: CGSize) -> String {
    let p = pixels(in: size)
    return "\(Int(p.width)) × \(Int(p.height))"
  }
}

/// Which picture a replay card captures. `.all` stacks every enabled mask's
/// region vertically so one card can show both the English and Chinese areas.
enum StudyShot: Codable, Equatable, Hashable {
  case all
  case mask(UUID)
  case timeOnly

  init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if let id = try? c.decode(UUID.self) { self = .mask(id); return }
    let kind = (try? c.decode(String.self)) ?? "all"
    self = kind == "none" ? .timeOnly : .all
  }

  func encode(to encoder: Encoder) throws {
    var c = encoder.singleValueContainer()
    switch self {
    case .all: try c.encode("all")
    case .timeOnly: try c.encode("none")
    case .mask(let id): try c.encode(id.uuidString)
    }
  }
}

struct StudyClip: Codable, Identifiable {
  var id = UUID()
  let start: Double
  let end: Double
  let text: String
  let source: String
  var auto = false

  init(id: UUID = UUID(), start: Double, end: Double, text: String, source: String, auto: Bool = false) {
    self.id = id
    self.start = start
    self.end = end
    self.text = text
    self.source = source
    self.auto = auto
  }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    id = try c.decode(UUID.self, forKey: .id)
    start = try c.decode(Double.self, forKey: .start)
    end = try c.decode(Double.self, forKey: .end)
    text = try c.decode(String.self, forKey: .text)
    source = try c.decode(String.self, forKey: .source)
    auto = try c.decodeIfPresent(Bool.self, forKey: .auto) ?? false
  }
}

/// Remembers a completed hard-subtitle OCR scan so reloading the same video
/// does not have to rescan; a changed mask signature makes it stale.
struct StudyScan: Codable {
  let duration: Double
  let signature: String
}

struct StudyBook: Codable {
  var masks = [StudyMask]()
  var shot: StudyShot = .all
  var clips = [StudyClip]()
  var anchor: Double?
  var scan: StudyScan?

  init() {}

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    masks = try c.decodeIfPresent([StudyMask].self, forKey: .masks) ?? []
    clips = try c.decodeIfPresent([StudyClip].self, forKey: .clips) ?? []
    anchor = try c.decodeIfPresent(Double.self, forKey: .anchor)
    scan = try c.decodeIfPresent(StudyScan.self, forKey: .scan)
    if let shot = try c.decodeIfPresent(StudyShot.self, forKey: .shot) {
      self.shot = shot
    } else if let id = try c.decodeIfPresent(UUID.self, forKey: .source) {
      // Books written before .all existed stored a single mask id, or null for time only.
      self.shot = .mask(id)
    } else if c.contains(.source) {
      self.shot = .timeOnly
    } else {
      self.shot = .all
    }
  }

  private enum CodingKeys: String, CodingKey {
    case masks, shot, source, clips, anchor, scan
  }

  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(masks, forKey: .masks)
    try c.encode(shot, forKey: .shot)
    try c.encode(clips, forKey: .clips)
    try c.encodeIfPresent(anchor, forKey: .anchor)
    try c.encodeIfPresent(scan, forKey: .scan)
  }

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

/// Turns a stream of OCR observations into replay segments: text appearing
/// opens a segment, text changing closes it and opens the next, an empty
/// observation closes it. Similar strings are treated as the same subtitle so
/// minor OCR noise does not split a line.
struct StudySegmenter {
  struct Segment {
    let start: Double
    let end: Double
    let text: String
    /// Time of the first frame that carried this text, best for a still image.
    let shotAt: Double
  }

  var minDuration = 0.5
  private var open: (start: Double, norm: String, display: String, shotAt: Double)?
  private(set) var segments = [Segment]()
  var isOpen: Bool { open != nil }

  static func normalize(_ text: String) -> String {
    text.unicodeScalars.filter { !CharacterSet.whitespacesAndNewlines.union(.punctuationCharacters).contains($0) }
      .map { Character($0) }.map { String($0) }.joined().lowercased()
  }

  static func similar(_ a: String, _ b: String) -> Bool {
    if a == b { return true }
    guard !a.isEmpty, !b.isEmpty else { return false }
    if a.contains(b) || b.contains(a) { return true }
    let (x, y) = (Array(a), Array(b))
    guard abs(x.count - y.count) <= max(3, max(x.count, y.count)/4) else { return false }
    var prev = Array(0...y.count)
    for (i, cx) in x.enumerated() {
      var cur = [i+1]
      for (j, cy) in y.enumerated() {
        cur.append(min(prev[j+1]+1, cur[j]+1, prev[j]+(cx == cy ? 0 : 1)))
      }
      prev = cur
    }
    return prev[y.count] <= max(2, max(x.count, y.count)/4)
  }

  /// Feeds one observation; `displayText` is the raw OCR text, empty when no
  /// subtitle shows. Returns the closed segment, if this observation ended one.
  @discardableResult
  mutating func feed(time: Double, displayText: String) -> Segment? {
    let norm = StudySegmenter.normalize(displayText)
    var closed: Segment? = nil
    if let cur = open {
      if !norm.isEmpty && StudySegmenter.similar(cur.norm, norm) { return nil }
      closed = close(at: time)
    }
    if !norm.isEmpty { open = (time, norm, displayText, time) }
    return closed
  }

  /// Closes the trailing segment at the end of a scan.
  @discardableResult
  mutating func finish(at time: Double) -> Segment? { close(at: time) }

  private mutating func close(at time: Double) -> Segment? {
    guard let cur = open else { return nil }
    open = nil
    guard time - cur.start >= minDuration else { return nil }
    let segment = Segment(start: cur.start, end: time, text: cur.display, shotAt: cur.shotAt)
    segments.append(segment)
    return segment
  }

  /// Joins adjacent segments with the same subtitle separated by short gaps.
  static func merged(_ input: [Segment], gap: Double = 0.4) -> [Segment] {
    var out = [Segment]()
    for seg in input {
      if let last = out.last, seg.start - last.end < gap, similar(last.text, seg.text) {
        out[out.count-1] = Segment(start: last.start, end: seg.end,
                                   text: last.text, shotAt: last.shotAt)
      } else {
        out.append(seg)
      }
    }
    return out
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

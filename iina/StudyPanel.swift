import Cocoa
import CryptoKit
import SwiftUI
import UniformTypeIdentifiers
import Vision

private final class MaskCanvas: NSView {
  weak var panel: StudyPanel?
  var picture = CGRect.zero { didSet { if oldValue != picture { needsDisplay = true } } }
  /// True when the video itself carries the blur, so only a hint is drawn.
  var blurred = true { didSet { if oldValue != blurred { needsDisplay = true } } }
  private var drag: (id: UUID, start: CGPoint, rect: CGRect, grip: Grip)?
  private var tracking: NSTrackingArea?
  override var isFlipped: Bool { true }
  override var mouseDownCanMoveWindow: Bool { false }

  private enum Grip {
    case move, n, e, s, w, ne, nw, se, sw
    var edges: StudyMask.Edges {
      switch self {
      case .n: return .top; case .s: return .bottom
      case .e: return .right; case .w: return .left
      case .ne: return [.top, .right]; case .nw: return [.top, .left]
      case .se: return [.bottom, .right]; case .sw: return [.bottom, .left]
      case .move: return []
      }
    }
    var cursor: NSCursor {
      switch self {
      case .n, .s: return .resizeUpDown
      case .e, .w: return .resizeLeftRight
      case .move: return .openHand
      default: return .crosshair
      }
    }
  }

  private func box(_ mask: StudyMask) -> CGRect {
    mask.pixels(in: picture.size).offsetBy(dx: picture.minX, dy: picture.minY)
  }

  /// Handle squares: corners 14pt, edge midpoints 12pt.
  private func handles(_ r: CGRect) -> [(Grip, CGRect)] {
    func sq(_ x: CGFloat, _ y: CGFloat, _ s: CGFloat) -> CGRect {
      CGRect(x: x - s/2, y: y - s/2, width: s, height: s)
    }
    return [
      (.nw, sq(r.minX, r.minY, 14)), (.ne, sq(r.maxX, r.minY, 14)),
      (.sw, sq(r.minX, r.maxY, 14)), (.se, sq(r.maxX, r.maxY, 14)),
      (.n, sq(r.midX, r.minY, 12)), (.s, sq(r.midX, r.maxY, 12)),
      (.w, sq(r.minX, r.midY, 12)), (.e, sq(r.maxX, r.midY, 12)),
    ]
  }

  private func target(_ point: CGPoint) -> (StudyMask, Grip)? {
    for mask in (panel?.book.masks ?? []).reversed() where mask.enabled && !mask.locked {
      let r = box(mask)
      if let grip = handles(r).first(where: { $0.1.contains(point) })?.0 { return (mask, grip) }
      if r.contains(point) { return (mask, .move) }
    }
    return nil
  }

  override func hitTest(_ point: NSPoint) -> NSView? {
    let p = convert(point, from: superview)
    return !isHidden && bounds.contains(p) && target(p) != nil ? self : nil
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    if let tracking { removeTrackingArea(tracking) }
    tracking = NSTrackingArea(rect: bounds,
        options: [.mouseMoved, .mouseEnteredAndExited, .activeInActiveApp, .inVisibleRect],
        owner: self, userInfo: nil)
    addTrackingArea(tracking!)
  }

  override func mouseExited(with event: NSEvent) {
    NSCursor.arrow.set()
  }

  override func mouseMoved(with event: NSEvent) {
    let p = convert(event.locationInWindow, from: nil)
    (target(p)?.1.cursor ?? .arrow).set()
  }

  override func draw(_ dirtyRect: NSRect) {
    for m in panel?.book.masks ?? [] where m.enabled {
      let r = box(m)
      NSColor(white: blurred ? 1 : 0.05, alpha: blurred ? 0.08 : 0.65).setFill()
      r.fill()
      (m.locked ? NSColor.gray : NSColor.systemTeal).setStroke()
      let border = NSBezierPath(rect: r)
      border.lineWidth = 1.5
      border.stroke()
      if !m.locked {
        NSColor.white.setFill()
        NSColor.systemTeal.setStroke()
        for (_, h) in handles(r) {
          let p = NSBezierPath(roundedRect: h.insetBy(dx: 2, dy: 2), xRadius: 2, yRadius: 2)
          p.lineWidth = 1.5
          p.fill()
          p.stroke()
        }
      }
      let attrs: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 10), .foregroundColor: NSColor.white,
        .strokeColor: NSColor.black, .strokeWidth: -3]
      let label = drag?.id == m.id && drag?.grip != .move
        ? m.sizeText(in: picture.size) : m.name
      label.draw(at: CGPoint(x: r.minX + 4, y: r.minY + 2), withAttributes: attrs)
    }
  }

  override func mouseDown(with event: NSEvent) {
    let p = convert(event.locationInWindow, from: nil)
    guard let (mask, grip) = target(p) else { return }
    drag = (mask.id, p, mask.rect, grip)
    needsDisplay = true
  }

  override func mouseDragged(with event: NSEvent) {
    guard let (id, start, rect, grip) = drag, let panel,
          let i = panel.book.masks.firstIndex(where: { $0.id == id }),
          picture.width > 0, picture.height > 0 else { return }
    let p = convert(event.locationInWindow, from: nil)
    let dx = (p.x - start.x)/picture.width, dy = (p.y - start.y)/picture.height
    if grip == .move {
      panel.book.masks[i].move(from: rect, dx: dx, dy: dy)
    } else {
      panel.book.masks[i].resize(from: rect, dx: dx, dy: dy, edges: grip.edges)
    }
    panel.maskGeometryChanged(id)
    needsDisplay = true
  }

  override func mouseUp(with event: NSEvent) {
    drag = nil
    needsDisplay = true
  }
}

final class StudyPanel: ObservableObject {
  private unowned let player: PlayerCore
  private weak var video: NSView?
  private let canvas = MaskCanvas()
  private weak var sidebar: NSView?
  private weak var opener: NSButton?
  private var timer: Timer?
  private var saveTask: DispatchWorkItem?
  private var media: URL?
  private var folder: URL?
  private var trackKey = ""
  private var generation = UUID()
  private var ticks = 0
  private var delay = 0.0
  private var waitingForSeek = false
  private var deadline = Date()
  private var labels = [UUID: String]()   // mask id -> mpv filter label
  private var sent = [UUID: CGRect]()   // mask id -> last blur region in video pixels
  private var blurOK = true
  private var scanToken = UUID()
  @Published var book = StudyBook() {
    didSet {
      canvas.needsDisplay = true
      saveTask?.cancel()
      let task = DispatchWorkItem { [weak self] in self?.save() }
      saveTask = task
      DispatchQueue.main.asyncAfter(deadline: .now()+0.3, execute: task)
      syncFilters()
    }
  }
  @Published var cues = [StudyCue]()
  @Published var current: Int?
  @Published var replay: StudyClip?
  @Published var repeatClip = false
  @Published var tab = 0
  @Published var message = ""
  @Published var subtitleStatus = "请选择字幕轨或载入外挂字幕"
  @Published var tracks = [Int: String]()
  @Published var sid = 0
  @Published var available = false
  @Published var scanning = false
  @Published var scanProgress = 0.0
  @Published var scanStatus = ""
  @Published var shotsVersion = 0

  init(player: PlayerCore, host: NSView, video: NSView) {
    self.player = player
    self.video = video
    canvas.panel = self
    host.addSubview(canvas, positioned: .above, relativeTo: video.superview)
    let view = NSHostingView(rootView: StudySidebar(panel: self))
    view.isHidden = true
    host.addSubview(view)
    sidebar = view
    let button = NSButton(title: "学习", target: self, action: #selector(toggle))
    button.bezelStyle = .rounded
    host.addSubview(button)
    opener = button
    for item in [view, button] as [NSView] { item.translatesAutoresizingMaskIntoConstraints = false }
    let width = view.widthAnchor.constraint(equalToConstant: 328)
    width.priority = .defaultHigh
    NSLayoutConstraint.activate([
      width, view.widthAnchor.constraint(lessThanOrEqualTo: host.widthAnchor),
      view.trailingAnchor.constraint(equalTo: host.trailingAnchor),
      view.topAnchor.constraint(equalTo: host.topAnchor, constant: 42),
      view.bottomAnchor.constraint(equalTo: host.bottomAnchor),
      button.trailingAnchor.constraint(equalTo: host.trailingAnchor, constant: -12),
      button.topAnchor.constraint(equalTo: host.topAnchor, constant: 48)
    ])
    let timer = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in self?.tick() }
    self.timer = timer
    RunLoop.main.add(timer, forMode: .common)
  }

  deinit { timer?.invalidate() }

  @objc func toggle() {
    sidebar?.isHidden.toggle()
    opener?.isHidden = sidebar?.isHidden == false
    tick()
  }

  func close() {
    save()
    replay = nil
    generation = UUID()
    trackKey = ""
    scanToken = UUID()
    for label in labels.values {
      player.mpv?.command(.vf, args: ["remove", "@"+label], checkError: false)
    }
    labels = [:]
    sent = [:]
    sidebar?.isHidden = true
    opener?.isHidden = false
  }

  private func save() {
    guard let folder, saveTask != nil else { return }
    saveTask?.cancel()
    saveTask = nil
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try JSONEncoder().encode(book).write(to: folder.appendingPathComponent("study.json"), options: .atomic)
    } catch { message = "保存失败：" + error.localizedDescription }
  }

  private func load(_ url: URL) {
    save()
    generation = UUID()
    scanToken = UUID()
    media = url
    folder = nil
    replay = nil
    message = ""
    current = nil
    cues = []
    tracks = [:]
    trackKey = ""
    scanning = false
    scanStatus = ""
    available = url.isFileURL
    var next = StudyBook()
    if url.isFileURL {
      let key = SHA256.hash(data: Data(url.standardizedFileURL.path.utf8)).map { String(format: "%02x", $0) }.joined()
      folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?
        .appendingPathComponent("IINA/Study/" + key)
      if let file = folder?.appendingPathComponent("study.json"), FileManager.default.fileExists(atPath: file.path) {
        do { next = try JSONDecoder().decode(StudyBook.self, from: Data(contentsOf: file)) }
        catch { folder = nil; message = "学习数据无法读取，已停止写入" }
      }
    }
    book = next
    saveTask?.cancel()
    saveTask = nil
  }

  // MARK: - Mask blur filters

  /// Frame size of the decoded video in pixels, matching mask unit coords.
  private func videoSize() -> CGSize? {
    guard let mpv = player.mpv else { return nil }
    let w = mpv.getInt(MPVProperty.width), h = mpv.getInt(MPVProperty.height)
    return w > 0 && h > 0 ? CGSize(width: w, height: h) : nil
  }

  private func blurGraph(_ mask: StudyMask, in size: CGSize) -> String {
    let r = mask.pixels(in: size).integral
    let sigma = Int(min(80, max(14, r.height * 0.45)))
    // Zero-copy hardware decoding feeds `videotoolbox` frames into the filter
    // chain; gblur needs software frames, so download them first.
    var head = ""
    let hw = player.mpv?.getString("hwdec-current") ?? ""
    if !hw.isEmpty && hw != "no" && !hw.hasSuffix("-copy") {
      head = "hwdownload,format=nv12,"
    }
    return head + "split[a][b];[a]crop=w=\(Int(r.width)):h=\(Int(r.height)):x=\(Int(r.minX)):y=\(Int(r.minY)),gblur=sigma=\(sigma)[c];[b][c]overlay=x=\(Int(r.minX)):y=\(Int(r.minY))"
  }

  func maskGeometryChanged(_ id: UUID) {
    guard blurOK, let label = labels[id], let size = videoSize(),
          let mask = book.masks.first(where: { $0.id == id }) else { return }
    let r = mask.pixels(in: size).integral
    guard sent[id] != r else { return }
    sent[id] = r
    let mpv = player.mpv
    mpv?.command(.vfCommand, args: [label, "x", "\(Int(r.minX))", "crop"], checkError: false)
    mpv?.command(.vfCommand, args: [label, "y", "\(Int(r.minY))", "crop"], checkError: false)
    mpv?.command(.vfCommand, args: [label, "w", "\(Int(r.width))", "crop"], checkError: false)
    mpv?.command(.vfCommand, args: [label, "h", "\(Int(r.height))", "crop"], checkError: false)
    mpv?.command(.vfCommand, args: [label, "x", "\(Int(r.minX))", "overlay"], checkError: false)
    mpv?.command(.vfCommand, args: [label, "y", "\(Int(r.minY))", "overlay"], checkError: false)
  }

  /// Keeps one labelled lavfi blur filter per enabled mask, so the mask looks
  /// like frosted glass on screen while card screenshots stay clean.
  private func syncFilters() {
    guard player.mpv != nil, let size = videoSize() else { return }
    let wanted = book.masks.filter { $0.enabled }
    for (id, label) in labels where !wanted.contains(where: { $0.id == id }) {
      player.mpv.command(.vf, args: ["remove", "@"+label], checkError: false)
      labels[id] = nil
      sent[id] = nil
    }
    for mask in wanted where labels[mask.id] == nil && blurOK {
      let label = "studymask-" + mask.id.uuidString.prefix(8).lowercased()
      let graph = blurGraph(mask, in: size)
      let spec = "@\(label):lavfi=graph=%\(graph.utf8.count)%\(graph)"
      var ok = false
      player.mpv.command(.vf, args: ["add", spec], checkError: false) { rv in ok = rv >= 0 }
      if ok {
        labels[mask.id] = label
        sent[mask.id] = mask.pixels(in: size).integral
      } else if blurOK {
        blurOK = false
        canvas.blurred = false
      }
    }
    for mask in wanted { maskGeometryChanged(mask.id) }
  }

  private func tick() {
    guard let video, let host = canvas.superview, host.window?.isVisible == true,
          player.info.state.loaded, let url = player.info.currentURL,
          video.window === host.window, !player.isInMiniPlayer else {
      canvas.isHidden = true
      return
    }
    if media != url { load(url) }
    let mpv = player.mpv!
    canvas.isHidden = !book.masks.contains(where: { $0.enabled })
    if !canvas.isHidden {
      canvas.frame = video.convert(video.bounds, to: host)
      if let d = mpv.getNode("osd-dimensions") as? [String: NSNumber] {
        canvas.picture = StudyGeometry.picture(in: canvas.bounds.size, dimensions: d)
      }
    }
    syncFilters()
    guard sidebar?.isHidden == false || replay != nil else { return }
    let now = mpv.getDouble("time-pos")
    if let clip = replay {
      if waitingForSeek {
        if !mpv.getFlag("seeking") && now >= clip.start-0.1 && now < clip.end+0.15 { waitingForSeek = false }
        else if Date() > deadline { replay = nil; message = "定位超时" }
      }
      if !waitingForSeek && (now >= clip.end || mpv.getFlag("eof-reached")) {
        if repeatClip { play(clip) } else { player.pause(); replay = nil }
      } else if !waitingForSeek && now < clip.start-0.2 { replay = nil }
    }
    ticks += 1
    if ticks % 8 == 1 && available { refreshTracks(url) }
    let index = StudyCue.current(cues, at: now-delay)
    if current != index { current = index }
  }

  private func refreshTracks(_ url: URL) {
    let mpv = player.mpv!
    delay = mpv.getDouble("sub-delay")
    let selected = mpv.getInt("sid")
    var labels = [Int: String]()
    var source = url, stream = -1
    for i in 0..<max(0, mpv.getInt("track-list/count")) {
      let path = "track-list/\(i)/"
      guard mpv.getString(path+"type") == "sub" else { continue }
      let id = mpv.getInt(path+"id")
      labels[id] = "#\(id) " + (mpv.getString(path+"title") ?? mpv.getString(path+"lang") ?? "字幕")
      if id == selected {
        if let external = mpv.getString(path+"external-filename") {
          source = URL(fileURLWithPath: external)
        } else { stream = mpv.getInt(path+"ff-index") }
      }
    }
    if labels != tracks { tracks = labels }
    if sid != selected { sid = selected }
    let key = "\(selected):\(stream):\(source.path)"
    guard trackKey != key else { return }
    trackKey = key
    generation = UUID()
    let token = generation
    current = nil
    cues = []
    guard labels[selected] != nil else { subtitleStatus = "请选择字幕轨，硬字幕可用遮罩截图"; return }
    subtitleStatus = "正在读取字幕…"
    let file = source, index = stream
    DispatchQueue.global(qos: .utility).async { [weak self] in
      let rows = FFmpegController.studyCues(file, stream: index)
      let result = rows.compactMap { row -> StudyCue? in
        guard let start = row["start"] as? Double, let end = row["end"] as? Double,
              let raw = row["text"] as? String else { return nil }
        let text = raw.replacingOccurrences(of: #"\{[^}]*\}"#, with: "", options: .regularExpression)
          .replacingOccurrences(of: "\\N", with: "\n")
        return StudyCue(start: start, end: end, text: text)
      }.sorted { $0.start < $1.start }
      DispatchQueue.main.async {
        guard let self, self.generation == token else { return }
        self.cues = result
        self.subtitleStatus = result.isEmpty ? "无可读文本，图形或硬字幕请用遮罩截图" : ""
      }
    }
  }

  func select(_ id: Int) {
    guard player.info.state.active else { return }
    _ = player.mpv.setString("sid", String(id))
    trackKey = ""
  }

  func openSubtitle() {
    let dialog = NSOpenPanel()
    dialog.allowedContentTypes = ["srt", "ass", "ssa", "vtt", "sub"].compactMap { UTType(filenameExtension: $0) }
    guard let window = sidebar?.window else { return }
    dialog.beginSheetModal(for: window) { [weak self] response in
      if response == .OK, let url = dialog.url {
        self?.trackKey = ""
        self?.player.loadExternalSubFile(url)
      }
    }
  }

  func jump(_ cue: StudyCue) {
    guard player.info.state.active else { return }
    replay = nil
    player.seek(absoluteSecond: max(0, cue.start+delay))
    player.resume()
  }

  func play(_ clip: StudyClip) {
    guard player.info.state.active else { return }
    replay = clip
    waitingForSeek = true
    deadline = Date().addingTimeInterval(3)
    player.seek(absoluteSecond: clip.start)
    player.resume()
  }

  func addMask() {
    var mask = StudyMask(name: "遮罩 \(book.masks.count+1)")
    mask.rect.origin.y = 0.82 - CGFloat(book.masks.count % 7)*0.1
    book.masks.append(mask)
    book.shot = .all
  }

  func resetMask(_ mask: StudyMask) {
    guard let i = book.masks.firstIndex(where: { $0.id == mask.id }) else { return }
    var fresh = StudyMask(name: mask.name)
    fresh.rect.origin.y = mask.rect.minY
    book.masks[i].rect = fresh.rect
  }

  func imageURL(_ clip: StudyClip) -> URL? {
    folder?.appendingPathComponent(clip.id.uuidString+".png")
  }

  // MARK: - Card images

  /// Crops `frame` by the shot selection; `.all` stacks every enabled mask's
  /// region vertically (topmost first) so one card shows both subtitle areas.
  static func cardPNG(_ frame: CGImage, shot: StudyShot, masks: [StudyMask]) -> Data? {
    let size = CGSize(width: frame.width, height: frame.height)
    let rects: [CGRect]
    switch shot {
    case .timeOnly: return nil
    case .mask(let id):
      rects = masks.filter { $0.id == id }.map { $0.pixels(in: size) }
    case .all:
      rects = masks.filter { $0.enabled }
        .sorted { $0.rect.minY < $1.rect.minY }.map { $0.pixels(in: size) }
    }
    var crops = rects.compactMap { r -> CGImage? in
      let c = r.integral.intersection(CGRect(origin: .zero, size: size))
      return c.isEmpty ? nil : frame.cropping(to: c)
    }
    if crops.count > 8 { crops = Array(crops.prefix(8)) }
    guard crops.first != nil else { return nil }
    let gap = 4, w = crops.map(\.width).max()!, h = crops.map(\.height).reduce(0,+) + gap*(crops.count-1)
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8,
                              bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    var y = 0
    for crop in crops {
      ctx.draw(crop, in: CGRect(x: (w-crop.width)/2, y: h-y-crop.height, width: crop.width, height: crop.height))
      y += crop.height + gap
    }
    guard let out = ctx.makeImage(),
          let png = NSBitmapImageRep(cgImage: out).representation(using: .png, properties: [:]) else { return nil }
    return png
  }

  /// Grabs a clean frame straight from the file, so blur filters and overlay
  /// masks never leak into card screenshots.
  private func capture(_ clip: StudyClip, at time: Double) {
    guard let url = media, let target = imageURL(clip) else { return }
    let shot = book.shot, masks = book.masks
    DispatchQueue.global(qos: .utility).async { [weak self] in
      guard let frame = FFmpegController.studyFrame(url, at: time),
            let png = StudyPanel.cardPNG(frame, shot: shot, masks: masks) else { return }
      try? png.write(to: target, options: .atomic)
      DispatchQueue.main.async { self?.shotsVersion += 1 }
    }
  }

  private func shotName() -> String {
    switch book.shot {
    case .all: return "全部遮罩"
    case .timeOnly: return "仅时间"
    case .mask(let id): return book.masks.first { $0.id == id }?.name ?? "遮罩"
    }
  }

  func mark(reset: Bool = false) {
    guard player.info.state.active, player.info.currentURL == media, let folder else { return }
    let now = player.mpv.getDouble("time-pos")
    message = ""
    guard !reset, let start = book.anchor else { book.anchor = now; return }
    let text = cues.filter { $0.start+delay < now && $0.end+delay > start }.map(\.text).joined(separator: " ")
    guard let clip = book.finish(at: now, text: text, source: shotName()) else {
      message = "结束时间必须晚于起点"; return
    }
    save()
    tab = 2
    guard book.shot != .timeOnly else { return }
    capture(clip, at: max(clip.start+0.05, now-0.15))
  }

  // MARK: - Automatic segmentation

  /// One replay card per subtitle cue; images are taken mid-cue.
  func autoFromCues() {
    guard !scanning, let folder, let url = media else { return }
    guard !cues.isEmpty else { message = "先选择一条可读取的文字字幕轨"; return }
    let offset = delay, shot = book.shot, masks = book.masks
    let existing = book.clips.map { $0.start }
    let cueList = cues
    scanning = true
    scanProgress = 0
    scanStatus = "正在按字幕生成分段…"
    let token = UUID()
    scanToken = token
    DispatchQueue.global(qos: .utility).async { [weak self] in
      var made = [(StudyClip, Data?)]()
      let total = Double(max(1, cueList.count))
      for (i, cue) in cueList.enumerated() {
        guard self?.scanToken == token else { break }
        let start = cue.start + offset, end = max(cue.end + offset, start + 0.1)
        guard !existing.contains(where: { abs($0 - start) < 0.3 }) else { continue }
        let clip = StudyClip(start: start, end: end, text: cue.text, source: "字幕", auto: true)
        var png: Data? = nil
        if shot != .timeOnly, let frame = FFmpegController.studyFrame(url, at: (start+end)/2) {
          png = StudyPanel.cardPNG(frame, shot: shot, masks: masks)
        }
        made.append((clip, png))
        DispatchQueue.main.async { self?.scanProgress = Double(i+1)/total }
      }
      DispatchQueue.main.async {
        guard let self, self.scanToken == token else { return }
        for (clip, png) in made {
          self.book.clips.append(clip)
          if let png, let target = self.imageURL(clip) {
            try? png.write(to: target, options: .atomic)
          }
        }
        self.scanning = false
        self.scanStatus = "已生成 \(made.count) 个分段"
        self.tab = 2
      }
    }
  }

  /// OCR scan of the enabled mask regions: subtitle appearance, change and
  /// disappearance become replay segments. Runs off the main thread.
  func scanHardsub() {
    guard !scanning, let url = media, let folder else { return }
    let masks = book.masks.filter { $0.enabled }
    guard !masks.isEmpty else { message = "先添加并启用遮住字幕的遮罩"; return }
    let duration = player.mpv.getDouble("duration")
    guard duration > 1 else { message = "无法读取视频时长"; return }
    scanning = true
    scanProgress = 0
    scanStatus = "正在扫描硬字幕…"
    let token = UUID()
    scanToken = token
    let signature = masks.map { String(format: "%.3f,%.3f,%.3f,%.3f", $0.rect.minX, $0.rect.minY, $0.rect.width, $0.rect.height) }.joined(separator: "|")
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      var segmenter = StudySegmenter()
      var results = [(StudySegmenter.Segment, CGImage?)]()
      var openShot: CGImage?
      var regions = [CGRect]()
      var size = CGSize.zero
      var sampled = 0
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.recognitionLanguages = ["en-US", "zh-Hans", "zh-Hant"]
      request.usesLanguageCorrection = false
      let scanned = FFmpegController.studyScan(url, from: 0, to: duration, every: 0.4) { frame, t in
        guard let self, self.scanToken == token else { return false }
        if size == .zero {
          size = CGSize(width: frame.width, height: frame.height)
          regions = masks.map { $0.pixels(in: size).integral }
        }
        var texts = [String]()
        for r in regions {
          let c = r.intersection(CGRect(origin: .zero, size: size))
          guard !c.isEmpty, let crop = frame.cropping(to: c) else { continue }
          let handler = VNImageRequestHandler(cgImage: crop, options: [:])
          try? handler.perform([request])
          let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
            .joined(separator: " ")
          if !text.isEmpty { texts.append(text) }
        }
        let joined = texts.joined(separator: "\n")
        if let closed = segmenter.feed(time: t, displayText: joined) {
          results.append((closed, openShot))
          openShot = nil
        }
        if !joined.isEmpty && openShot == nil && segmenter.isOpen { openShot = frame.copy() }
        sampled += 1
        if sampled % 10 == 0 {
          DispatchQueue.main.async { [weak self] in
            self?.scanProgress = t/duration
            self?.scanStatus = String(format: "正在扫描硬字幕… %02d:%02d", Int(t)/60, Int(t)%60)
          }
        }
        return true
      }
      if let tail = segmenter.finish(at: duration) { results.append((tail, openShot)) }
      // Merge repeated detections of the same line separated by a short gap.
      var merged = [(StudySegmenter.Segment, CGImage?)]()
      for (seg, shot) in results {
        if let last = merged.last, seg.start - last.0.end < 0.4,
           StudySegmenter.similar(last.0.text, seg.text) {
          merged[merged.count-1].0 = StudySegmenter.Segment(
            start: last.0.start, end: seg.end, text: last.0.text, shotAt: last.0.shotAt)
        } else {
          merged.append((seg, shot))
        }
      }
      DispatchQueue.main.async {
        guard let self, self.scanToken == token else { return }
        self.scanning = false
        if scanned < 0 {
          self.scanStatus = "扫描失败：无法解码视频"
          return
        }
        // Replace previous OCR cards; manual clips are untouched.
        let old = self.book.clips.filter { $0.auto && $0.source == "硬字幕" }
        for clip in old {
          if let file = self.imageURL(clip) { try? FileManager.default.removeItem(at: file) }
        }
        self.book.clips.removeAll { $0.auto && $0.source == "硬字幕" }
        for (seg, shot) in merged {
          let clip = StudyClip(start: seg.start, end: seg.end, text: seg.text, source: "硬字幕", auto: true)
          self.book.clips.append(clip)
          if let shot, let png = StudyPanel.cardPNG(shot, shot: .all, masks: masks),
             let target = self.imageURL(clip) {
            try? png.write(to: target, options: .atomic)
          }
        }
        self.book.scan = StudyScan(duration: duration, signature: signature)
        self.scanStatus = merged.isEmpty ? "扫描完成，没有识别到字幕" : "扫描完成，生成 \(merged.count) 个分段"
        self.tab = 2
      }
    }
  }

  func cancelScan() {
    scanToken = UUID()
    scanning = false
    scanStatus = "扫描已取消"
  }
}

private struct StudySidebar: View {
  @ObservedObject var panel: StudyPanel

  private func time(_ seconds: Double) -> String {
    String(format: "%02d:%05.2f", Int(seconds)/60, seconds.truncatingRemainder(dividingBy: 60))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Text("视频学习").font(.headline)
        Spacer()
        Button("收起") { panel.toggle() }
      }
      if panel.available {
        HStack {
          Button(panel.book.anchor == nil ? "标记开始" : "标记结束") { panel.mark() }
          if let start = panel.book.anchor {
            Text(time(start)).monospacedDigit()
            Button("重设起点") { panel.mark(reset: true) }
          }
        }
        if !panel.message.isEmpty { Text(panel.message).foregroundColor(.orange) }
        if panel.replay != nil {
          HStack {
            Text("回放中")
            Toggle("循环", isOn: $panel.repeatClip)
            Button("退出回放") { panel.replay = nil }
          }
        }
        Picker("", selection: $panel.tab) {
          Text("字幕").tag(0)
          Text("遮罩").tag(1)
          Text("重点 · \(panel.book.clips.count)").tag(2)
        }.labelsHidden().pickerStyle(.segmented)
        if panel.tab == 0 { subtitles }
        else if panel.tab == 1 { masks }
        else { clips }
      } else { Text("请打开本地视频") }
      Spacer(minLength: 0)
    }
    .padding(12).frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(.regularMaterial)
  }

  private var subtitles: some View {
    VStack {
      HStack {
        Picker("", selection: Binding(get: { panel.sid }, set: { panel.select($0) })) {
          Text("关闭字幕").tag(0)
          ForEach(panel.tracks.keys.sorted(), id: \.self) { id in Text(panel.tracks[id] ?? "").tag(id) }
        }.labelsHidden()
        Button("载入外挂") { panel.openSubtitle() }
      }
      if !panel.subtitleStatus.isEmpty { Text(panel.subtitleStatus).foregroundColor(.secondary) }
      ScrollViewReader { proxy in
        ScrollView {
          LazyVStack(alignment: .leading) {
            ForEach(panel.cues.indices, id: \.self) { i in
              let cue = panel.cues[i]
              Button { panel.jump(cue) } label: {
                VStack(alignment: .leading) {
                  Text(time(cue.start)).font(.caption).foregroundColor(.secondary)
                  Text(cue.text).fixedSize(horizontal: false, vertical: true)
                }.frame(maxWidth: .infinity, alignment: .leading).padding(8)
                  .background(panel.current == i ? Color.accentColor.opacity(0.28) : Color.clear)
                  .contentShape(Rectangle())
              }.buttonStyle(.plain).id(i)
            }
          }
        }.onChange(of: panel.current) { i in if let i { proxy.scrollTo(i, anchor: .center) } }
          .onAppear { if let i = panel.current { proxy.scrollTo(i, anchor: .center) } }
      }
    }
  }

  private var masks: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        Button("＋ 新增遮罩") { panel.addMask() }
        Text("拖框移动；拖任意边或四角独立调整宽高。锁定后鼠标穿透。").foregroundColor(.secondary)
        Picker("卡片截图", selection: $panel.book.shot) {
          Text("全部启用的遮罩").tag(StudyShot.all)
          ForEach(panel.book.masks) { m in Text(m.name).tag(StudyShot.mask(m.id)) }
          Text("仅时间/无画面").tag(StudyShot.timeOnly)
        }
        ForEach($panel.book.masks) { $mask in
          VStack {
            HStack {
              TextField("名称", text: $mask.name)
              TextField("标签（如英文）", text: $mask.tag)
            }
            HStack {
              Toggle("显示", isOn: $mask.enabled)
              Toggle("锁定", isOn: $mask.locked)
              Spacer()
              Button("重置") { panel.resetMask(mask) }
              Button("删除") {
                let id = mask.id
                if panel.book.shot == .mask(id) { panel.book.shot = .all }
                panel.book.masks.removeAll { $0.id == id }
              }
            }
            Text(String(format: "宽 %.0f%% · 高 %.0f%%", mask.rect.width*100, mask.rect.height*100))
              .font(.caption).foregroundColor(.secondary)
          }.padding(8).background(Color.secondary.opacity(0.1)).cornerRadius(8)
        }
      }
    }
  }

  private var clips: some View {
    VStack(alignment: .leading) {
      HStack {
        Button("按字幕分段") { panel.autoFromCues() }.disabled(panel.cues.isEmpty || panel.scanning)
        Button("OCR 分段") { panel.scanHardsub() }
          .disabled(panel.scanning || !panel.book.masks.contains { $0.enabled })
      }
      if panel.scanning {
        ProgressView(value: panel.scanProgress)
        HStack {
          Text(panel.scanStatus).foregroundColor(.secondary)
          Spacer()
          Button("取消") { panel.cancelScan() }
        }
      } else if !panel.scanStatus.isEmpty {
        Text(panel.scanStatus).foregroundColor(.secondary)
      }
      if panel.replay == nil { Toggle("循环回放", isOn: $panel.repeatClip) }
      if panel.book.clips.isEmpty { Text("点击开始，再依次标记每段结束；或用上方按钮自动分段。") }
      ScrollView {
        LazyVStack {
          ForEach(panel.book.clips.reversed()) { clip in
            VStack(alignment: .leading) {
              Button { panel.play(clip) } label: {
                VStack(alignment: .leading) {
                  Text("▶  " + time(clip.start) + " – " + time(clip.end)).monospacedDigit()
                  if let file = panel.imageURL(clip), let image = NSImage(contentsOf: file) {
                    Image(nsImage: image).resizable().scaledToFit()
                  }
                  if !clip.text.isEmpty { Text(clip.text).fixedSize(horizontal: false, vertical: true) }
                }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
              }.buttonStyle(.plain)
              HStack {
                Text(clip.source + (clip.auto ? " · 自动" : "")).foregroundColor(.secondary)
                Spacer()
                Button("删除") {
                  if panel.replay?.id == clip.id { panel.replay = nil }
                  panel.book.clips.removeAll { $0.id == clip.id }
                  if let file = panel.imageURL(clip) { try? FileManager.default.removeItem(at: file) }
                }
              }
            }.padding(10).background(panel.replay?.id == clip.id ? Color.accentColor.opacity(0.25) : Color.secondary.opacity(0.1)).cornerRadius(8)
          }
        }.id(panel.shotsVersion)
      }
    }
  }
}

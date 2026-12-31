import Cocoa
import CryptoKit
import SwiftUI
import UniformTypeIdentifiers

private final class MaskCanvas: NSView {
  weak var panel: StudyPanel?
  var picture = CGRect.zero { didSet { if oldValue != picture { needsDisplay = true } } }
  private var drag: (UUID, CGPoint, CGRect, Bool)?
  override var isFlipped: Bool { true }
  override var mouseDownCanMoveWindow: Bool { false }

  private func box(_ mask: StudyMask) -> CGRect {
    mask.pixels(in: picture.size).offsetBy(dx: picture.minX, dy: picture.minY)
  }

  private func target(_ point: CGPoint) -> StudyMask? {
    panel?.book.masks.last { $0.enabled && !$0.locked && box($0).contains(point) }
  }

  override func hitTest(_ point: NSPoint) -> NSView? {
    let p = convert(point, from: superview)
    return !isHidden && bounds.contains(p) && target(p) != nil ? self : nil
  }

  override func draw(_ dirtyRect: NSRect) {
    for m in panel?.book.masks ?? [] where m.enabled {
      let r = box(m)
      NSColor.black.setFill()
      r.fill()
      if !m.locked {
        NSColor.systemTeal.setStroke()
        NSBezierPath(rect: r).stroke()
        NSColor.systemTeal.setFill()
        CGRect(x: r.maxX-10, y: r.maxY-10, width: 10, height: 10).fill()
      }
    }
  }

  override func mouseDown(with event: NSEvent) {
    let p = convert(event.locationInWindow, from: nil)
    guard let m = target(p) else { return }
    let r = box(m)
    drag = (m.id, p, m.rect, p.x >= r.maxX-16 && p.y >= r.maxY-16)
  }

  override func mouseDragged(with event: NSEvent) {
    guard let (id, start, rect, resize) = drag, let panel,
          let i = panel.book.masks.firstIndex(where: { $0.id == id }),
          picture.width > 0, picture.height > 0 else { return }
    let p = convert(event.locationInWindow, from: nil)
    panel.book.masks[i].drag(from: rect, dx: (p.x-start.x)/picture.width,
                             dy: (p.y-start.y)/picture.height, resize: resize)
  }

  override func mouseUp(with event: NSEvent) { drag = nil }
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
  @Published var book = StudyBook() {
    didSet {
      canvas.needsDisplay = true
      saveTask?.cancel()
      let task = DispatchWorkItem { [weak self] in self?.save() }
      saveTask = task
      DispatchQueue.main.asyncAfter(deadline: .now()+0.3, execute: task)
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
    media = url
    folder = nil
    replay = nil
    message = ""
    current = nil
    cues = []
    tracks = [:]
    trackKey = ""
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
    mask.rect.origin.y = 0.84 - CGFloat(book.masks.count % 7)*0.11
    book.masks.append(mask)
    book.source = mask.id
  }

  func imageURL(_ clip: StudyClip) -> URL? {
    folder?.appendingPathComponent(clip.id.uuidString+".png")
  }

  func mark(reset: Bool = false) {
    guard player.info.state.active, player.info.currentURL == media, let folder else { return }
    let now = player.mpv.getDouble("time-pos")
    message = ""
    guard !reset, let start = book.anchor else { book.anchor = now; return }
    let mask = book.masks.first { $0.id == book.source }
    let text = cues.filter { $0.start+delay < now && $0.end+delay > start }.map(\.text).joined(separator: " ")
    guard let clip = book.finish(at: now, text: text, source: mask?.name ?? "") else {
      message = "结束时间必须晚于起点"; return
    }
    save()
    tab = 2
    guard let mask, let target = imageURL(clip) else { return }
    // mpv's video mode excludes both its OSD and our AppKit mask canvas.
    let frame = folder.appendingPathComponent(UUID().uuidString+".png")
    defer { try? FileManager.default.removeItem(at: frame) }
    player.mpv.command(.screenshotToFile, args: [frame.path, "video"], checkError: false)
    guard let image = NSImage(contentsOf: frame)?.cgImage(forProposedRect: nil, context: nil, hints: nil),
          let crop = image.cropping(to: mask.pixels(in: CGSize(width: image.width, height: image.height)).integral),
          let png = NSBitmapImageRep(cgImage: crop).representation(using: .png, properties: [:]) else {
      message = "截图不可用，已保留时间段"; return
    }
    do { try png.write(to: target, options: .atomic) }
    catch { message = "图片保存失败，已保留时间段" }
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
        Text("拖动黑框移动，拖右下角缩放。收起学习栏后仍可调整。").foregroundColor(.secondary)
        Picker("卡片截图", selection: $panel.book.source) {
          Text("仅文字或时间").tag(nil as UUID?)
          ForEach(panel.book.masks) { m in Text(m.name).tag(Optional(m.id)) }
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
              Button("删除") {
                let id = mask.id
                if panel.book.source == id { panel.book.source = nil }
                panel.book.masks.removeAll { $0.id == id }
              }
            }
          }.padding(8).background(Color.secondary.opacity(0.1)).cornerRadius(8)
        }
      }
    }
  }

  private var clips: some View {
    VStack(alignment: .leading) {
      if panel.replay == nil { Toggle("循环回放", isOn: $panel.repeatClip) }
      if panel.book.clips.isEmpty { Text("点击开始，再依次标记每段结束。") }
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
                Text(clip.source).foregroundColor(.secondary)
                Spacer()
                Button("删除") {
                  if panel.replay?.id == clip.id { panel.replay = nil }
                  panel.book.clips.removeAll { $0.id == clip.id }
                  if let file = panel.imageURL(clip) { try? FileManager.default.removeItem(at: file) }
                }
              }
            }.padding(10).background(panel.replay?.id == clip.id ? Color.accentColor.opacity(0.25) : Color.secondary.opacity(0.1)).cornerRadius(8)
          }
        }
      }
    }
  }
}

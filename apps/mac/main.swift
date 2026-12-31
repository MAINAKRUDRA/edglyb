// Blood Browser for Mac: a window around the engine. The engine is the bundled `blood-browser` program,
// driven over a private pipe with the DevTools protocol, so no network port is opened. It sends pictures of
// the page; this sends back mouse, keys and scrolling. Each tab is a native window tab.
import AppKit
import UniformTypeIdentifiers

typealias JSON = [String: Any]

// MARK: - Addresses

/// What the address bar opens: an address as it is, a bare host over HTTPS, and anything else as a search.
func destination(_ typed: String) -> String? {
    let text = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    if text.isEmpty { return nil }
    let lower = text.lowercased()
    if ["http://", "https://", "file:///"].contains(where: lower.hasPrefix) || lower == "about:blank" {
        return text.replacingOccurrences(of: " ", with: "%20")
    }
    let host = text.prefix { !"/?#".contains($0) }
    let name = host.split(separator: ":", omittingEmptySubsequences: false).first.map(String.init) ?? ""
    let port = host.dropFirst(name.count)
    let portOK = port.isEmpty || (port.count > 1 && port.dropFirst().allSatisfy(\.isNumber))
    if portOK && !text.contains(" ") && !text.contains("@") {
        if name == "localhost" || name == "127.0.0.1" { return "http://" + text }
        if name.contains(".") && !name.hasPrefix(".") && !name.hasSuffix(".") && !name.contains("..") { return "https://" + text }
    }
    var search = URLComponents(string: "https://duckduckgo.com/")!
    search.queryItems = [URLQueryItem(name: "q", value: text)]
    // URLComponents leaves `+` alone, which a server reads as a space.
    return search.string?.replacingOccurrences(of: "+", with: "%2B")
}

/// A name for a downloaded file that stays in its folder, isn't hidden and doesn't replace another file.
func freePlace(for suggested: String, in folder: URL) -> URL {
    var name = suggested.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_").filter { !$0.isNewline && $0 != "\0" }
    while name.hasPrefix(".") { name.removeFirst() }
    if name.isEmpty { name = "download" }
    let stem = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
    var url = folder.appendingPathComponent(name), n = 2
    while FileManager.default.fileExists(atPath: url.path) {
        url = folder.appendingPathComponent(ext.isEmpty ? "\(stem) \(n)" : "\(stem) \(n).\(ext)")
        n += 1
    }
    return url
}

// MARK: - The engine

final class Engine {
    private let process = Process()
    private let input = Pipe(), output = Pipe()
    private let writer = DispatchQueue(label: "engine.write")
    private var next = 0
    private var waiting: [Int: (JSON?) -> Void] = [:]
    var pages: [String: Page] = [:]
    var onEvent: (String, JSON) -> Void = { _, _ in }
    var onExit: () -> Void = {}

    func start(_ program: URL, profile: URL) throws {
        // The engine reads commands from descriptor 3 and answers on 4.
        process.executableURL = URL(fileURLWithPath: "/bin/sh")
        process.arguments = ["-c", #"exec "$0" "$@" 3<&0 4>&1 </dev/null >/dev/null"#, program.path,
                             "--remote-debugging-pipe", "--no-startup-window", "--user-data-dir=" + profile.path,
                             "--lang=" + (Locale.preferredLanguages.first ?? "en-US")]
        process.standardInput = input
        process.standardOutput = output
        try process.run()
        Thread.detachNewThread { [weak self, output] in
            var buffer = Data()
            while true {
                let chunk = output.fileHandleForReading.availableData
                if chunk.isEmpty { break }
                var from = chunk.startIndex
                while let end = chunk[from...].firstIndex(of: 0) {
                    buffer.append(chunk[from..<end])
                    autoreleasepool { self?.receive(buffer) }
                    buffer.removeAll(keepingCapacity: true)
                    from = end + 1
                }
                buffer.append(chunk[from...])
            }
            DispatchQueue.main.async { self?.onExit() }
        }
    }

    func stop() { process.terminate() }

    /// Runs on the reading thread, so pictures are decoded away from the interface.
    private func receive(_ data: Data) {
        guard let message = try? JSONSerialization.jsonObject(with: data) as? JSON else { return }
        let params = message["params"] as? JSON ?? [:]
        let session = message["sessionId"] as? String
        if message["method"] as? String == "Page.screencastFrame" {
            var picture: CGImage?
            if let text = params["data"] as? String, let bytes = Data(base64Encoded: text),
               let source = CGImageSourceCreateWithData(bytes as CFData, nil) {
                picture = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary)
            }
            let number = params["sessionId"] as? Int ?? 0
            DispatchQueue.main.async {
                self.send("Page.screencastFrameAck", ["sessionId": number], session)
                if let session, let picture { self.pages[session]?.show(picture) }
            }
            return
        }
        DispatchQueue.main.async {
            if let id = message["id"] as? Int {
                self.waiting.removeValue(forKey: id)?(message["result"] as? JSON)
            } else if let method = message["method"] as? String {
                if let session { self.pages[session]?.event(method, params) } else { self.onEvent(method, params) }
            }
        }
    }

    func send(_ method: String, _ params: JSON = [:], _ session: String? = nil, _ done: ((JSON?) -> Void)? = nil) {
        next += 1
        var message: JSON = ["id": next, "method": method, "params": params]
        if let session { message["sessionId"] = session }
        if let done { waiting[next] = done }
        guard var data = try? JSONSerialization.data(withJSONObject: message) else { return }
        data.append(0)
        let handle = input.fileHandleForWriting
        writer.async { try? handle.write(contentsOf: data) }
    }
}

// MARK: - Keys

/// The physical key's DOM `code`, by Mac key number.
let keyCodes: [UInt16: String] = [
    0: "KeyA", 1: "KeyS", 2: "KeyD", 3: "KeyF", 4: "KeyH", 5: "KeyG", 6: "KeyZ", 7: "KeyX", 8: "KeyC", 9: "KeyV", 11: "KeyB",
    12: "KeyQ", 13: "KeyW", 14: "KeyE", 15: "KeyR", 16: "KeyY", 17: "KeyT", 18: "Digit1", 19: "Digit2", 20: "Digit3", 21: "Digit4",
    22: "Digit6", 23: "Digit5", 24: "Equal", 25: "Digit9", 26: "Digit7", 27: "Minus", 28: "Digit8", 29: "Digit0", 30: "BracketRight",
    31: "KeyO", 32: "KeyU", 33: "BracketLeft", 34: "KeyI", 35: "KeyP", 37: "KeyL", 38: "KeyJ", 39: "Quote", 40: "KeyK", 41: "Semicolon",
    42: "Backslash", 43: "Comma", 44: "Slash", 45: "KeyN", 46: "KeyM", 47: "Period", 49: "Space", 50: "Backquote"]
/// Keys that have a name instead of a character: DOM key and Windows key number.
let namedKeys: [UInt16: (String, Int)] = [
    36: ("Enter", 13), 76: ("Enter", 13), 48: ("Tab", 9), 51: ("Backspace", 8), 53: ("Escape", 27), 117: ("Delete", 46),
    115: ("Home", 36), 119: ("End", 35), 116: ("PageUp", 33), 121: ("PageDown", 34),
    123: ("ArrowLeft", 37), 124: ("ArrowRight", 39), 125: ("ArrowDown", 40), 126: ("ArrowUp", 38),
    122: ("F1", 112), 120: ("F2", 113), 99: ("F3", 114), 118: ("F4", 115), 96: ("F5", 116), 97: ("F6", 117)]

func modifiers(_ flags: NSEvent.ModifierFlags) -> Int {
    (flags.contains(.option) ? 1 : 0) + (flags.contains(.control) ? 2 : 0) + (flags.contains(.command) ? 4 : 0) + (flags.contains(.shift) ? 8 : 0)
}

/// `Input.dispatchKeyEvent` for a Mac key event. `text` is what it types, if anything.
func keyMessage(_ type: String, _ e: NSEvent, text: String = "") -> JSON {
    var m: JSON = ["type": type, "modifiers": modifiers(e.modifierFlags), "autoRepeat": type != "keyUp" && e.isARepeat]
    if let (name, number) = namedKeys[e.keyCode] {
        m["key"] = name; m["windowsVirtualKeyCode"] = number
        m["code"] = e.keyCode == 76 ? "NumpadEnter" : name
    } else {
        let code = keyCodes[e.keyCode] ?? ""
        m["key"] = text.isEmpty ? (e.charactersIgnoringModifiers ?? "") : text
        m["code"] = code
        if code.hasPrefix("Key") || code.hasPrefix("Digit") { m["windowsVirtualKeyCode"] = Int(code.unicodeScalars.last!.value) }
        if code == "Space" { m["windowsVirtualKeyCode"] = 32 }
    }
    if !text.isEmpty { m["text"] = text }
    return m
}

// MARK: - The page's picture, which takes its mouse and keys

final class PageView: NSView, NSTextInputClient {
    weak var page: Page?
    private var typing: NSEvent?
    private var marked = ""
    private var wheel = CGPoint.zero, wheelAt = CGPoint.zero, wheelDue = false
    private var moveDue = false, lastMove: NSEvent?
    private var asked = Date.distantPast
    private(set) var cursor = NSCursor.arrow

    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { false }

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layerContentsRedrawPolicy = .never
        layer?.contentsGravity = .topLeft
        layer?.backgroundColor = NSColor.white.cgColor
        setAccessibilityElement(true)
        setAccessibilityRole(.image)
        setAccessibilityLabel("Web page")
    }
    required init?(coder: NSCoder) { fatalError() }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        trackingAreas.forEach(removeTrackingArea)
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseMoved, .cursorUpdate, .activeInKeyWindow, .inVisibleRect], owner: self))
    }
    override func setFrameSize(_ size: NSSize) { super.setFrameSize(size); page?.resized() }
    override func viewDidChangeBackingProperties() { page?.resized() }
    override func cursorUpdate(with event: NSEvent) { cursor.set() }

    func point(_ e: NSEvent) -> CGPoint {
        let p = convert(e.locationInWindow, from: nil), zoom = page?.zoom ?? 1
        return CGPoint(x: p.x / zoom, y: p.y / zoom)
    }

    private func mouse(_ type: String, _ e: NSEvent, _ button: String, buttons: Int) {
        let p = point(e)
        var m: JSON = ["type": type, "x": p.x, "y": p.y, "button": button, "buttons": buttons, "modifiers": modifiers(e.modifierFlags)]
        if type != "mouseMoved" { m["clickCount"] = max(1, e.clickCount) }
        page?.send("Input.dispatchMouseEvent", m)
    }

    override func mouseDown(with e: NSEvent) {
        window?.makeFirstResponder(self)
        if e.modifierFlags.contains(.control) { return rightMouseDown(with: e) }
        flushMove()
        page?.clicked = Date()
        mouse("mousePressed", e, "left", buttons: 1)
    }
    override func mouseUp(with e: NSEvent) {
        if e.modifierFlags.contains(.control) { return }
        flushMove()
        mouse("mouseReleased", e, "left", buttons: 0)
        page?.openSelect(at: point(e))
    }
    override func mouseDragged(with e: NSEvent) { move(e) }
    override func mouseMoved(with e: NSEvent) { move(e) }
    override func otherMouseDown(with e: NSEvent) {
        switch e.buttonNumber {
        case 2: page?.clicked = Date(); mouse("mousePressed", e, "middle", buttons: 4)
        case 3: page?.travel(-1)
        case 4: page?.travel(1)
        default: break
        }
    }
    override func otherMouseUp(with e: NSEvent) { if e.buttonNumber == 2 { mouse("mouseReleased", e, "middle", buttons: 0) } }
    override func rightMouseDown(with e: NSEvent) {
        window?.makeFirstResponder(self)
        page?.contextMenu(at: point(e), e)
    }

    /// Moves are sent at most 60 times a second.
    private func move(_ e: NSEvent) {
        lastMove = e
        if moveDue { return }
        moveDue = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) { [weak self] in self?.flushMove() }
    }
    private func flushMove() {
        moveDue = false
        guard let e = lastMove else { return }
        lastMove = nil
        let dragging = e.type == .leftMouseDragged
        mouse("mouseMoved", e, dragging ? "left" : "none", buttons: dragging ? 1 : 0)
        if !dragging && Date().timeIntervalSince(asked) > 0.08 {
            asked = Date()
            page?.askCursor(at: point(e))
        }
    }
    func setCursor(_ name: String) {
        let new: NSCursor
        switch name {
        case "pointer": new = .pointingHand
        case "text", "vertical-text": new = .iBeam
        case "grab": new = .openHand
        case "grabbing": new = .closedHand
        case "crosshair": new = .crosshair
        case "not-allowed", "no-drop": new = .operationNotAllowed
        case "ew-resize", "col-resize", "e-resize", "w-resize": new = .resizeLeftRight
        case "ns-resize", "row-resize", "n-resize", "s-resize": new = .resizeUpDown
        default: new = .arrow
        }
        cursor = new
        if let window, window.isKeyWindow, bounds.contains(convert(window.mouseLocationOutsideOfEventStream, from: nil)) { new.set() }
    }

    override func scrollWheel(with e: NSEvent) {
        let step: CGFloat = e.hasPreciseScrollingDeltas ? 1 : 40
        wheel.x -= e.scrollingDeltaX * step
        wheel.y -= e.scrollingDeltaY * step
        wheelAt = point(e)
        if wheelDue { return }
        wheelDue = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) { [weak self] in
            guard let self else { return }
            self.wheelDue = false
            let zoom = self.page?.zoom ?? 1
            self.page?.send("Input.dispatchMouseEvent", ["type": "mouseWheel", "x": self.wheelAt.x, "y": self.wheelAt.y,
                                                       "deltaX": self.wheel.x / zoom, "deltaY": self.wheel.y / zoom])
            self.wheel = .zero
        }
    }

    // Keys go through the input method, so accents and Arabic, Chinese or Japanese keyboards work.
    override func keyDown(with e: NSEvent) {
        page?.clicked = Date()
        if !e.modifierFlags.isDisjoint(with: [.control, .command]) {
            page?.send("Input.dispatchKeyEvent", keyMessage("rawKeyDown", e))
            return
        }
        typing = e
        interpretKeyEvents([e])
        typing = nil
    }
    override func keyUp(with e: NSEvent) { page?.send("Input.dispatchKeyEvent", keyMessage("keyUp", e)) }
    override func doCommand(by selector: Selector) {
        guard let e = typing else { return }
        let enter = namedKeys[e.keyCode]?.0 == "Enter"
        page?.send("Input.dispatchKeyEvent", keyMessage(enter ? "keyDown" : "rawKeyDown", e, text: enter ? "\r" : ""))
    }
    func insertText(_ string: Any, replacementRange: NSRange) {
        let text = (string as? NSAttributedString)?.string ?? string as? String ?? ""
        let composed = !marked.isEmpty
        marked = ""
        if let e = typing, !composed, text == e.characters {
            page?.send("Input.dispatchKeyEvent", keyMessage("keyDown", e, text: text))
        } else if !text.isEmpty {
            page?.send("Input.insertText", ["text": text])
        }
    }
    func setMarkedText(_ string: Any, selectedRange: NSRange, replacementRange: NSRange) {
        marked = (string as? NSAttributedString)?.string ?? string as? String ?? ""
    }
    func unmarkText() { marked = "" }
    func selectedRange() -> NSRange { NSRange(location: 0, length: 0) }
    func markedRange() -> NSRange { marked.isEmpty ? NSRange(location: NSNotFound, length: 0) : NSRange(location: 0, length: marked.utf16.count) }
    func hasMarkedText() -> Bool { !marked.isEmpty }
    func attributedSubstring(forProposedRange range: NSRange, actualRange: NSRangePointer?) -> NSAttributedString? { nil }
    func validAttributesForMarkedText() -> [NSAttributedString.Key] { [] }
    func characterIndex(for point: NSPoint) -> Int { 0 }
    /// shortcut: the input method's candidate list opens at the pointer, not the caret; ask the page for the caret if that matters.
    func firstRect(forCharacterRange range: NSRange, actualRange: NSRangePointer?) -> NSRect { NSRect(origin: NSEvent.mouseLocation, size: .zero) }

    // The Edit menu. The page's own handlers see the key; the text goes through the Mac's clipboard.
    private func command(_ key: String, shift: Bool = false) {
        let m: JSON = ["key": key, "code": "Key" + key.uppercased(), "windowsVirtualKeyCode": Int(key.uppercased().unicodeScalars.first!.value),
                       "modifiers": shift ? 12 : 4]
        for type in ["rawKeyDown", "keyUp"] { page?.send("Input.dispatchKeyEvent", m.merging(["type": type]) { a, _ in a }) }
    }
    private func toClipboard(then key: String) {
        page?.evaluate("""
        (()=>{let d=document;for(;;){let f=d.activeElement;try{if(f&&f.contentDocument){d=f.contentDocument;continue}}catch(e){}break}
        let e=d.activeElement;if(e&&typeof e.selectionStart==='number'&&e.type!=='password')return e.value.slice(e.selectionStart,e.selectionEnd);
        return e&&e.type==='password'?'':String(d.getSelection())})()
        """) { [weak self] value in
            if let text = value as? String, !text.isEmpty {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
            }
            self?.command(key)
        }
    }
    @objc func copy(_ sender: Any?) { toClipboard(then: "c") }
    @objc func cut(_ sender: Any?) { toClipboard(then: "x") }
    @objc func paste(_ sender: Any?) {
        if let text = NSPasteboard.general.string(forType: .string) { page?.send("Input.insertText", ["text": text]) }
    }
    @objc override func selectAll(_ sender: Any?) { command("a") }
    @objc func undo(_ sender: Any?) { command("z") }
    @objc func redo(_ sender: Any?) { command("z", shift: true) }
}

// MARK: - A tab

final class Page: NSWindowController, NSWindowDelegate, NSToolbarDelegate, NSSearchFieldDelegate {
    let engine: Engine
    let view = PageView(frame: .zero)
    let address = NSSearchField()
    let notice = NSTextField(wrappingLabelWithString: "")
    let progress = NSProgressIndicator()
    private var target: String?
    private var session: String?
    private var url = "", loading = false
    private var history: [Int] = [], at = 0
    private var addressWidth = NSLayoutConstraint()
    private var casting = false, resizeDue = false
    private(set) var zoom: CGFloat = 1
    var clicked = Date.distantPast
    private var backButton = NSButton(), forwardButton = NSButton(), reloadButton = NSButton()

    /// `adopt` is a page the engine opened itself (a pop-up or a `target=_blank` link).
    init(engine: Engine, open first: String? = nil, adopt: String? = nil) {
        self.engine = engine
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 800),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init(window: window)
        window.title = "New Tab"
        window.titleVisibility = .hidden
        window.tabbingMode = .preferred
        window.tabbingIdentifier = "browser"
        window.minSize = NSSize(width: 480, height: 320)
        window.delegate = self
        window.isReleasedWhenClosed = false
        layOut(window)
        view.page = self
        if let adopt { attach(adopt) } else {
            engine.send("Target.createTarget", ["url": "about:blank"]) { [weak self] r in
                guard let self, let id = r?["targetId"] as? String else { return }
                self.attach(id, then: first)
            }
        }
    }
    required init?(coder: NSCoder) { fatalError() }

    private func layOut(_ window: NSWindow) {
        address.placeholderString = "Search or enter address"
        address.sendsWholeSearchString = true
        address.controlSize = .large
        address.font = .systemFont(ofSize: 13)
        address.usesSingleLineMode = true
        address.lineBreakMode = .byTruncatingTail
        address.cell?.isScrollable = true
        address.delegate = self
        address.target = self
        address.action = #selector(go)
        address.setAccessibilityLabel("Address")
        addressWidth = address.widthAnchor.constraint(equalToConstant: 200)
        addressWidth.isActive = true
        fitAddress()

        let content = NSView()
        progress.style = .bar
        progress.isIndeterminate = true
        progress.controlSize = .small
        progress.isDisplayedWhenStopped = false
        notice.alignment = .center
        notice.textColor = .secondaryLabelColor
        notice.isHidden = true
        for v in [view, notice, progress] as [NSView] { v.translatesAutoresizingMaskIntoConstraints = false; content.addSubview(v) }
        NSLayoutConstraint.activate([
            view.topAnchor.constraint(equalTo: content.topAnchor), view.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            view.leadingAnchor.constraint(equalTo: content.leadingAnchor), view.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            progress.topAnchor.constraint(equalTo: content.topAnchor, constant: -4),
            progress.leadingAnchor.constraint(equalTo: content.leadingAnchor), progress.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            notice.centerXAnchor.constraint(equalTo: content.centerXAnchor), notice.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            notice.widthAnchor.constraint(lessThanOrEqualTo: content.widthAnchor, multiplier: 0.7)])
        window.contentView = content
        let bar = NSToolbar(identifier: "browser")
        bar.delegate = self
        bar.displayMode = .iconOnly
        window.toolbar = bar
        window.toolbarStyle = .unified
        showState()
    }

    /// A toolbar hides a field that asks for more room than there is, so it gets what the buttons leave.
    private func fitAddress() { addressWidth.constant = max(200, (window?.frame.width ?? 0) - 260) }
    func windowDidResize(_ n: Notification) { fitAddress() }

    private static let items = ["back", "forward", "reload", "address"].map { NSToolbarItem.Identifier($0) }
    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] { Self.items }
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] { Self.items }
    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier id: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item = NSToolbarItem(itemIdentifier: id)
        func button(_ symbol: String, _ label: String, _ action: Selector) -> NSButton {
            let b = NSButton(image: NSImage(systemSymbolName: symbol, accessibilityDescription: label)!, target: self, action: action)
            b.bezelStyle = .toolbar
            b.toolTip = label
            item.label = label
            return b
        }
        switch id.rawValue {
        case "back": backButton = button("chevron.left", "Back", #selector(goBack)); item.view = backButton
        case "forward": forwardButton = button("chevron.right", "Forward", #selector(goForward)); item.view = forwardButton
        case "reload": reloadButton = button("arrow.clockwise", "Reload", #selector(reloadPage)); item.view = reloadButton
        default: item.label = "Address"; item.view = address; item.visibilityPriority = .high; item.isBordered = true
        }
        showState()
        return item
    }

    // MARK: Talking to the page

    func send(_ method: String, _ params: JSON = [:], _ done: ((JSON?) -> Void)? = nil) {
        if let session { engine.send(method, params, session, done) }
    }
    func evaluate(_ script: String, _ done: @escaping (Any?) -> Void = { _ in }) {
        send("Runtime.evaluate", ["expression": script, "returnByValue": true]) { done(($0?["result"] as? JSON)?["value"]) }
    }

    private func attach(_ id: String, then first: String? = nil) {
        target = id
        engine.send("Target.attachToTarget", ["targetId": id, "flatten": true]) { [weak self] r in
            guard let self, let session = r?["sessionId"] as? String else { self?.say("This page could not be opened."); return }
            self.session = session
            self.engine.pages[session] = self
            self.send("Page.enable")
            self.send("Page.setInterceptFileChooserDialog", ["enabled": true])
            self.applySize()
            self.cast(self.window?.occlusionState.contains(.visible) ?? false)
            if let first { self.open(first) }
        }
    }

    func owns(_ id: String?) -> Bool { target != nil && target == id }

    func open(_ destination: String) {
        guard session != nil else { return }
        url = destination
        if destination != "about:blank" { address.stringValue = destination }
        say(nil)
        setLoading(true)
        window?.makeFirstResponder(view)
        send("Page.navigate", ["url": destination]) { [weak self] r in
            guard let self else { return }
            // A download ends the navigation without being a failure.
            if let error = r?["errorText"] as? String, error != "net::ERR_ABORTED" {
                self.setLoading(false)
                self.say("Can’t open \(destination)\n\n\(error)")
            } else if r == nil || r?["errorText"] != nil { self.setLoading(false) }
            self.refreshHistory()
        }
    }

    func event(_ method: String, _ p: JSON) {
        switch method {
        case "Page.frameStartedLoading": if p["frameId"] as? String == target { setLoading(true) }
        case "Page.frameStoppedLoading": if p["frameId"] as? String == target { setLoading(false); refreshHistory() }
        case "Page.frameNavigated":
            guard let frame = p["frame"] as? JSON, frame["parentId"] == nil else { return }
            say(nil)
            refreshHistory()
        case "Page.navigatedWithinDocument": refreshHistory()
        case "Page.javascriptDialogOpening": dialog(p)
        case "Page.fileChooserOpened": chooseFiles(p)
        case "Inspector.targetCrashed": crashed()
        default: break
        }
    }

    /// Title and address as the engine reports them.
    func info(_ i: JSON) {
        if let u = i["url"] as? String, !u.isEmpty { url = u; showAddress() }
        let title = i["title"] as? String ?? ""
        window?.title = !title.isEmpty ? title : url.isEmpty || url == "about:blank" ? "New Tab" : url
    }

    func crashed() {
        if let session { engine.pages[session] = nil }
        session = nil
        target = nil
        casting = false
        setLoading(false)
        say("This page stopped working.\n\nPress ⌘R to open it again.")
    }

    // MARK: State on screen

    func show(_ picture: CGImage) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        view.layer?.contentsScale = window?.backingScaleFactor ?? 2
        view.layer?.contents = picture
        CATransaction.commit()
    }

    private func say(_ text: String?) {
        notice.stringValue = text ?? ""
        notice.isHidden = text == nil
        if text != nil { view.layer?.contents = nil }
        view.layer?.backgroundColor = (text == nil ? NSColor.white : NSColor.windowBackgroundColor).cgColor
    }
    private func setLoading(_ on: Bool) {
        loading = on
        if on { progress.startAnimation(nil) } else { progress.stopAnimation(nil) }
        showState()
    }
    private func showState() {
        backButton.isEnabled = at > 0
        forwardButton.isEnabled = at + 1 < history.count
        reloadButton.image = NSImage(systemSymbolName: loading ? "xmark" : "arrow.clockwise", accessibilityDescription: loading ? "Stop" : "Reload")
        reloadButton.toolTip = loading ? "Stop" : "Reload"
    }
    private func showAddress() {
        if address.currentEditor() == nil { address.stringValue = url == "about:blank" ? "" : url }
    }
    private func refreshHistory() {
        send("Page.getNavigationHistory") { [weak self] r in
            guard let self, let r, let all = r["entries"] as? [JSON] else { return }
            self.at = r["currentIndex"] as? Int ?? 0
            // The blank page a tab starts with is not somewhere to go back to.
            let blank = all.count > 1 && all[0]["url"] as? String == "about:blank" ? 1 : 0
            self.history = all.dropFirst(blank).compactMap { $0["id"] as? Int }
            self.at = max(0, self.at - blank)
            self.showState()
        }
    }

    // MARK: Size and zoom

    func resized() {
        if resizeDue { return }
        resizeDue = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.resizeDue = false; self?.applySize() }
    }
    private func applySize() {
        let size = view.bounds.size
        if size.width < 1 || size.height < 1 { return }
        send("Emulation.setDeviceMetricsOverride", ["width": Int(size.width / zoom), "height": Int(size.height / zoom),
                                                   "deviceScaleFactor": (window?.backingScaleFactor ?? 2) * zoom, "mobile": false])
    }
    private func cast(_ on: Bool) {
        if on == casting || session == nil { return }
        casting = on
        send(on ? "Page.startScreencast" : "Page.stopScreencast", on ? ["format": "jpeg", "quality": 92, "maxFramesInFlight": 3] : [:])
    }
    /// Only tabs that can be seen draw pictures.
    func windowDidChangeOcclusionState(_ n: Notification) { cast(window?.occlusionState.contains(.visible) ?? false) }
    private func setZoom(_ z: CGFloat) { zoom = min(3, max(0.5, z)); applySize() }
    @objc func zoomIn(_ s: Any?) { setZoom(zoom * 1.1) }
    @objc func zoomOut(_ s: Any?) { setZoom(zoom / 1.1) }
    @objc func zoomReset(_ s: Any?) { setZoom(1) }

    // MARK: Going places

    @objc func go() {
        guard let to = destination(address.stringValue) else { return }
        if session == nil { restart(to) } else { open(to) }
    }
    @objc func openLocation(_ s: Any?) { window?.makeFirstResponder(address); address.selectText(nil) }
    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        if selector != #selector(cancelOperation(_:)) { return false }
        window?.makeFirstResponder(view)
        showAddress()
        return true
    }
    func travel(_ step: Int) {
        if history.indices.contains(at + step) { send("Page.navigateToHistoryEntry", ["entryId": history[at + step]]) { [weak self] _ in self?.refreshHistory() } }
    }
    @objc func goBack(_ s: Any?) { travel(-1) }
    @objc func goForward(_ s: Any?) { travel(1) }
    @objc func reloadPage(_ s: Any?) {
        if session == nil { return restart(url) }
        if loading { send("Page.stopLoading"); setLoading(false) } else { say(nil); send("Page.reload") }
    }
    private func restart(_ to: String) {
        say(nil)
        engine.send("Target.createTarget", ["url": "about:blank"]) { [weak self] r in
            if let id = r?["targetId"] as? String { self?.attach(id, then: to) }
        }
    }
    @objc func validateMenuItem(_ item: NSMenuItem) -> Bool {
        switch item.action {
        case #selector(goBack): return at > 0
        case #selector(goForward): return at + 1 < history.count
        default: return true
        }
    }

    // MARK: What the engine leaves to a window

    func askCursor(at p: CGPoint) {
        evaluate("""
        (()=>{let e=document.elementFromPoint(\(p.x),\(p.y));if(!e)return'';let c=getComputedStyle(e).cursor;if(c!=='auto')return c;
        if(e.closest('a[href]'))return'pointer';if(e.isContentEditable||e.matches('textarea,input:not([type=button],[type=submit],[type=reset],[type=checkbox],[type=radio],[type=range],[type=file],[type=color],[type=image])'))return'text';return''})()
        """) { [weak self] in self?.view.setCursor($0 as? String ?? "") }
    }

    /// The engine draws a closed list box; its choices are shown in a Mac menu.
    func openSelect(at p: CGPoint) {
        let find = "document.elementFromPoint(\(p.x),\(p.y))"
        evaluate("""
        (()=>{let e=\(find);e=e&&e.closest('select');if(!e||e.multiple||e.size>1||e.disabled)return null;let r=e.getBoundingClientRect();window.__bloodSelect=e;
        return{x:r.x,y:r.bottom,w:r.width,at:e.selectedIndex,items:[...e.options].map(o=>({t:o.label,off:o.disabled||!!(o.parentElement&&o.parentElement.disabled),g:o.parentElement&&o.parentElement.label||''}))}})()
        """) { [weak self] value in
            guard let self, let v = value as? JSON, let items = v["items"] as? [JSON], !items.isEmpty else { return }
            let menu = NSMenu()
            menu.autoenablesItems = false
            var group = ""
            for (i, o) in items.enumerated() {
                let g = o["g"] as? String ?? ""
                if g != group { group = g; if !g.isEmpty { menu.addItem(.sectionHeader(title: g)) } }
                let item = NSMenuItem(title: o["t"] as? String ?? "", action: #selector(self.pickOption), keyEquivalent: "")
                item.target = self
                item.tag = i
                item.isEnabled = o["off"] as? Bool != true
                if i == v["at"] as? Int { item.state = .on }
                menu.addItem(item)
            }
            func n(_ k: String) -> CGFloat { CGFloat((v[k] as? NSNumber)?.doubleValue ?? 0) * self.zoom }
            menu.minimumWidth = n("w")
            menu.popUp(positioning: nil, at: NSPoint(x: n("x"), y: n("y") + 2), in: self.view)
        }
    }
    @objc private func pickOption(_ item: NSMenuItem) {
        evaluate("""
        (()=>{let e=window.__bloodSelect;delete window.__bloodSelect;if(!e||e.selectedIndex===\(item.tag))return;e.selectedIndex=\(item.tag);
        e.dispatchEvent(new Event('input',{bubbles:true,composed:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()
        """)
    }

    func contextMenu(at p: CGPoint, _ e: NSEvent) {
        evaluate("(()=>{let e=document.elementFromPoint(\(p.x),\(p.y)),a=e&&e.closest('a[href]');return a?a.href:''})()") { [weak self] value in
            guard let self else { return }
            let menu = NSMenu(), link = value as? String ?? ""
            func add(_ title: String, _ action: Selector, _ target: AnyObject?, _ object: Any? = nil) {
                let i = NSMenuItem(title: title, action: action, keyEquivalent: "")
                i.target = target
                i.representedObject = object
                menu.addItem(i)
            }
            if link.hasPrefix("http://") || link.hasPrefix("https://") {
                add("Open Link in New Tab", #selector(self.openLink), self, link)
                add("Copy Link", #selector(self.copyLink), self, link)
                menu.addItem(.separator())
            }
            add("Copy", #selector(PageView.copy(_:)), self.view)
            add("Paste", #selector(PageView.paste(_:)), self.view)
            add("Select All", #selector(PageView.selectAll(_:)), self.view)
            menu.addItem(.separator())
            add("Back", #selector(self.goBack), self)
            add("Forward", #selector(self.goForward), self)
            add("Reload", #selector(self.reloadPage), self)
            NSMenu.popUpContextMenu(menu, with: e, for: self.view)
        }
    }
    @objc private func openLink(_ i: NSMenuItem) { if let u = i.representedObject as? String { app.newPage(beside: self, open: u, front: false) } }
    @objc private func copyLink(_ i: NSMenuItem) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(i.representedObject as? String ?? "", forType: .string)
    }

    private func dialog(_ p: JSON) {
        guard let window else { return }
        let kind = p["type"] as? String ?? "alert"
        let alert = NSAlert()
        let host = URL(string: p["url"] as? String ?? "")?.host ?? "This page"
        alert.messageText = kind == "beforeunload" ? "Leave this page?" : "\(host) says"
        alert.informativeText = kind == "beforeunload" ? "Changes you made may not be saved." : String((p["message"] as? String ?? "").prefix(2000))
        alert.addButton(withTitle: kind == "beforeunload" ? "Leave" : "OK")
        if kind != "alert" { alert.addButton(withTitle: "Cancel") }
        let field = NSTextField(string: p["defaultPrompt"] as? String ?? "")
        if kind == "prompt" {
            field.frame = NSRect(x: 0, y: 0, width: 260, height: 24)
            alert.accessoryView = field
            alert.window.initialFirstResponder = field
        }
        alert.beginSheetModal(for: window) { [weak self] answer in
            self?.send("Page.handleJavaScriptDialog", ["accept": answer == .alertFirstButtonReturn, "promptText": field.stringValue])
        }
    }

    private func chooseFiles(_ p: JSON) {
        guard let window, let node = p["backendNodeId"] as? Int else { return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p["mode"] as? String == "selectMultiple"
        panel.beginSheetModal(for: window) { [weak self] answer in
            if answer == .OK { self?.send("DOM.setFileInputFiles", ["files": panel.urls.map(\.path), "backendNodeId": node]) }
        }
    }

    // MARK: Window

    @objc override func newWindowForTab(_ sender: Any?) { app.newPage(beside: self) }
    func windowWillClose(_ n: Notification) {
        if let session { engine.pages[session] = nil }
        if let target { engine.send("Target.closeTarget", ["targetId": target]) }
        session = nil
        app.closed(self)
    }
}

// MARK: - The application

final class App: NSObject, NSApplicationDelegate {
    private var engine = Engine()
    private var pages: [Page] = []
    private var downloads: [String: String] = [:]
    private var quitting = false
    private let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Blood Browser")
    private var incoming: URL { support.appendingPathComponent("Incoming") }
    private var asked: [String] = []

    func applicationDidFinishLaunching(_ n: Notification) {
        signal(SIGPIPE, SIG_IGN)
        makeMenu()
        startEngine()
        if asked.isEmpty { newPage() }
        asked.forEach { newPage(open: $0) }
        asked = []
        NSApp.activate(ignoringOtherApps: true)
    }

    private func startEngine() {
        do {
            // Cookies and site data are private to this account.
            for folder in [support, incoming] {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            }
            engine.onEvent = { [weak self] in self?.event($0, $1) }
            engine.onExit = { [weak self] in self?.engineStopped() }
            try engine.start(Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/blood-browser"), profile: support.appendingPathComponent("Profile"))
            engine.send("Target.setDiscoverTargets", ["discover": true])
            engine.send("Browser.setDownloadBehavior", ["behavior": "allowAndName", "downloadPath": incoming.path, "eventsEnabled": true])
        } catch { fail("The browser engine could not start.", error.localizedDescription) }
    }

    private func engineStopped() {
        if quitting { return }
        fail("The browser engine stopped.", "Open Blood Browser again to continue.")
    }
    private func fail(_ title: String, _ text: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = text
        alert.runModal()
        quitting = true
        NSApp.terminate(nil)
    }

    @discardableResult
    func newPage(beside: Page? = nil, open: String? = nil, adopt: String? = nil, front: Bool = true) -> Page {
        let page = Page(engine: engine, open: open, adopt: adopt)
        pages.append(page)
        guard let window = page.window else { return page }
        if let host = beside?.window {
            window.setFrame(host.frame, display: false)
            host.addTabbedWindow(window, ordered: .above)
            if front { window.makeKeyAndOrderFront(nil) }
        } else {
            window.center()
            window.setFrameAutosaveName(pages.count == 1 ? "browser" : "")
            window.makeKeyAndOrderFront(nil)
        }
        if front && open == nil && adopt == nil { window.makeFirstResponder(page.address) }
        return page
    }
    func closed(_ page: Page) { DispatchQueue.main.async { self.pages.removeAll { $0 === page } } }

    private func event(_ method: String, _ p: JSON) {
        let info = p["targetInfo"] as? JSON
        switch method {
        case "Target.targetCreated":
            guard let info, info["type"] as? String == "page", let id = info["targetId"] as? String,
                  let opener = pages.first(where: { $0.owns(info["openerId"] as? String) }), !pages.contains(where: { $0.owns(id) }) else { return }
            // Only a page the person just used may take the front.
            newPage(beside: opener, adopt: id, front: Date().timeIntervalSince(opener.clicked) < 2)
        case "Target.targetInfoChanged":
            if let info { pages.first { $0.owns(info["targetId"] as? String) }?.info(info) }
        case "Target.targetCrashed": pages.first { $0.owns(p["targetId"] as? String) }?.crashed()
        case "Target.targetDestroyed": pages.first { $0.owns(p["targetId"] as? String) }?.window?.close()
        case "Browser.downloadWillBegin":
            if let id = p["guid"] as? String { downloads[id] = p["suggestedFilename"] as? String ?? "" }
        case "Browser.downloadProgress": downloaded(p)
        default: break
        }
    }

    private func downloaded(_ p: JSON) {
        guard let id = p["guid"] as? String, let state = p["state"] as? String, state != "inProgress", let name = downloads.removeValue(forKey: id),
              state == "completed", !id.contains("/") else { return }
        let folder = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        var from = incoming.appendingPathComponent(id), place = freePlace(for: name, in: folder)
        do {
            // Marked as downloaded, so macOS checks programs before they first run.
            var values = URLResourceValues()
            values.quarantineProperties = [kLSQuarantineAgentNameKey as String: "Blood Browser", kLSQuarantineTypeKey as String: kLSQuarantineTypeWebDownload as String]
            try from.setResourceValues(values)
            try FileManager.default.moveItem(at: from, to: place)
            place.removeAllCachedResourceValues()
            NSWorkspace.shared.activateFileViewerSelecting([place])
        } catch {
            let alert = NSAlert()
            alert.messageText = "The download could not be saved."
            alert.informativeText = error.localizedDescription
            alert.runModal()
        }
    }

    /// Links that other apps send here.
    func application(_ application: NSApplication, open urls: [URL]) {
        for u in urls.map(\.absoluteString) {
            if NSApp.mainMenu == nil { asked.append(u) } else { newPage(beside: front, open: u) }
        }
    }
    private var front: Page? { (NSApp.keyWindow ?? NSApp.mainWindow)?.windowController as? Page ?? pages.last }

    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if !hasVisibleWindows && pages.isEmpty { newPage() }
        return true
    }
    func applicationWillTerminate(_ n: Notification) { quitting = true; engine.send("Browser.close"); Thread.sleep(forTimeInterval: 0.3); engine.stop() }

    @objc func newTab(_ s: Any?) { newPage(beside: front) }
    @objc func newWindow(_ s: Any?) { newPage() }

    private func makeMenu() {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [(String, Selector?, String, NSEvent.ModifierFlags, AnyObject?)]) -> NSMenu {
            let m = NSMenu(title: title)
            for (name, action, key, flags, target) in items {
                if name == "-" { m.addItem(.separator()); continue }
                let i = NSMenuItem(title: name, action: action, keyEquivalent: key)
                i.keyEquivalentModifierMask = flags
                i.target = target
                m.addItem(i)
            }
            let holder = NSMenuItem()
            holder.submenu = m
            bar.addItem(holder)
            return m
        }
        let gap: (String, Selector?, String, NSEvent.ModifierFlags, AnyObject?) = ("-", nil, "", [], nil)
        _ = menu("Blood Browser", [
            ("About Blood Browser", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "", [], nil), gap,
            ("Hide Blood Browser", #selector(NSApplication.hide(_:)), "h", .command, nil), gap,
            ("Quit Blood Browser", #selector(NSApplication.terminate(_:)), "q", .command, nil)])
        _ = menu("File", [
            ("New Tab", #selector(newTab), "t", .command, self), ("New Window", #selector(newWindow), "n", .command, self),
            ("Open Location…", #selector(Page.openLocation), "l", .command, nil), gap,
            ("Close Tab", #selector(NSWindow.performClose(_:)), "w", .command, nil)])
        _ = menu("Edit", [
            ("Undo", #selector(PageView.undo(_:)), "z", .command, nil), ("Redo", #selector(PageView.redo(_:)), "z", [.command, .shift], nil), gap,
            ("Cut", #selector(PageView.cut(_:)), "x", .command, nil), ("Copy", #selector(PageView.copy(_:)), "c", .command, nil),
            ("Paste", #selector(PageView.paste(_:)), "v", .command, nil), ("Select All", #selector(NSResponder.selectAll(_:)), "a", .command, nil)])
        _ = menu("View", [
            ("Reload Page", #selector(Page.reloadPage), "r", .command, nil), gap,
            ("Actual Size", #selector(Page.zoomReset), "0", .command, nil), ("Zoom In", #selector(Page.zoomIn), "=", .command, nil),
            ("Zoom Out", #selector(Page.zoomOut), "-", .command, nil), gap,
            ("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control], nil)])
        _ = menu("History", [("Back", #selector(Page.goBack), "[", .command, nil), ("Forward", #selector(Page.goForward), "]", .command, nil)])
        NSApp.windowsMenu = menu("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m", .command, nil)])
        NSApp.mainMenu = bar
    }
}

// MARK: - Start

if CommandLine.arguments.contains("--self-test") {
    let cases: [(String, String?)] = [
        ("", nil), ("example.com", "https://example.com"), (" example.com/a?b=c ", "https://example.com/a?b=c"), ("http://a.b", "http://a.b"),
        ("localhost:3000/x", "http://localhost:3000/x"), ("example.com:8443", "https://example.com:8443"), ("riyadh weather", "https://duckduckgo.com/?q=riyadh%20weather"),
        ("c++", "https://duckduckgo.com/?q=c%2B%2B"), ("javascript:alert(1)", "https://duckduckgo.com/?q=javascript:alert(1)"), ("what is 3.5?", "https://duckduckgo.com/?q=what%20is%203.5?"),
        ("الرياض", "https://duckduckgo.com/?q=%D8%A7%D9%84%D8%B1%D9%8A%D8%A7%D8%B6"), ("a@b.com", "https://duckduckgo.com/?q=a@b.com")]
    for (typed, want) in cases { precondition(destination(typed) == want, "\(typed) -> \(destination(typed) ?? "nil")") }
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    precondition(freePlace(for: "../../.zshrc", in: folder).lastPathComponent == "_.._.zshrc")
    precondition(freePlace(for: "", in: folder).lastPathComponent == "download")
    try! Data().write(to: folder.appendingPathComponent("a.pdf"))
    precondition(freePlace(for: "a.pdf", in: folder).lastPathComponent == "a 2.pdf")
    try! FileManager.default.removeItem(at: folder)
    print("ok")
    exit(0)
}
let app = App()
NSApplication.shared.setActivationPolicy(.regular)
NSApplication.shared.delegate = app
NSApplication.shared.run()

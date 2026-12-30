// Draws the app icon: a drop on a rounded square. usage: icon OUT.iconset
import AppKit
let folder = CommandLine.arguments[1]
try! FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
for (points, scale) in [16, 32, 128, 256, 512].flatMap({ p in [1, 2].map { (p, $0) } }) {
    let px = points * scale, u = CGFloat(px) / 1024
    let map = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: map)
    let plate = NSBezierPath(roundedRect: NSRect(x: 100 * u, y: 100 * u, width: 824 * u, height: 824 * u), xRadius: 185 * u, yRadius: 185 * u)
    NSGradient(starting: NSColor(red: 0.86, green: 0.12, blue: 0.16, alpha: 1), ending: NSColor(red: 0.50, green: 0.02, blue: 0.08, alpha: 1))!.draw(in: plate, angle: -90)
    let drop = NSBezierPath()
    func at(_ x: CGFloat, _ y: CGFloat) -> NSPoint { NSPoint(x: x * u, y: y * u) }
    drop.move(to: at(512, 790))
    drop.curve(to: at(702, 430), controlPoint1: at(560, 680), controlPoint2: at(702, 560))
    drop.curve(to: at(512, 240), controlPoint1: at(702, 325), controlPoint2: at(617, 240))
    drop.curve(to: at(322, 430), controlPoint1: at(407, 240), controlPoint2: at(322, 325))
    drop.curve(to: at(512, 790), controlPoint1: at(322, 560), controlPoint2: at(464, 680))
    NSColor.white.setFill()
    drop.fill()
    try! map.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(folder)/icon_\(points)x\(points)\(scale == 2 ? "@2x" : "").png"))
}

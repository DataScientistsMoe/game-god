import AppKit

// Build the macOS icon set from the same vector mark used by the website.
let output = URL(fileURLWithPath: CommandLine.arguments[1])
guard let logo = NSImage(contentsOfFile: "web/logo.svg") else {
    fatalError("Could not read web/logo.svg")
}
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
                                     bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                     isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: image)
        let factor = CGFloat(pixels) / 1024
        let transform = NSAffineTransform()
        transform.scale(by: factor)
        transform.concat()
        let background = NSBezierPath(roundedRect: NSRect(x: 12, y: 12, width: 1000, height: 1000),
                                      xRadius: 225, yRadius: 225)
        let top = NSColor(srgbRed: 0.13, green: 0.26, blue: 0.27, alpha: 1)
        let bottom = NSColor(srgbRed: 0.04, green: 0.06, blue: 0.10, alpha: 1)
        NSGradient(starting: top, ending: bottom)?.draw(in: background, angle: -70)
        logo.draw(in: NSRect(x: 153, y: 209, width: 718, height: 650))
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 1 ? "" : "@2x"
        let file = "icon_\(size)x\(size)\(suffix).png"
        try image.representation(using: .png, properties: [:])!.write(to: output.appendingPathComponent(file))
    }
}

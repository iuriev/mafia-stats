// OCR кадров через Apple Vision (только macOS): для каждого пути печатает строку JSON
// {"file": "...", "items": [{"t": "текст", "x": 0..1, "y": 0..1 (сверху), "w": .., "h": ..}]}.
// Сборка: swiftc -O scripts/videos/ocr.swift -o .cache/ocr
import Foundation
import Vision
import AppKit

for path in CommandLine.arguments.dropFirst() {
  var items: [[String: Any]] = []
  if let img = NSImage(contentsOfFile: path),
     let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.recognitionLanguages = ["uk-UA", "ru-RU", "en-US"]
    req.usesLanguageCorrection = false
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
    for o in req.results ?? [] {
      guard let c = o.topCandidates(1).first else { continue }
      let b = o.boundingBox
      items.append(["t": c.string, "x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height])
    }
  }
  let obj: [String: Any] = ["file": path, "items": items]
  if let d = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: d, encoding: .utf8) { print(s) }
}

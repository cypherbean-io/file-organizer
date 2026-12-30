// Waits until the named app shows a window, and fails if it shows none in time.

import CoreGraphics
import Foundation

let app = CommandLine.arguments[1]
let deadline = Date().addingTimeInterval(45)

while Date() < deadline {
  let windows =
    CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  for window in windows {
    let owner = window[kCGWindowOwnerName as String] as? String ?? ""
    // Ordinary windows are on layer 0. The Dock, the menu bar and alerts are on others.
    let layer = window[kCGWindowLayer as String] as? Int ?? -1
    let bounds = window[kCGWindowBounds as String] as? [String: Double] ?? [:]
    if [app, "File Organizer"].contains(owner), layer == 0 {
      print("\(owner) shows a window of \(bounds["Width"] ?? 0) by \(bounds["Height"] ?? 0)")
      exit(0)
    }
  }
  Thread.sleep(forTimeInterval: 0.5)
}
print("\(app) showed no window")
exit(1)

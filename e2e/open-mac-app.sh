#!/bin/bash
# Opens the app in a disk image as Finder does, and waits for its window. WebDriver can't drive
# WKWebView, so this is all that CI can check of the window on macOS.
#
# Usage: e2e/open-mac-app.sh <disk image> <folder for the evidence>
set -euo pipefail

image=$1
evidence=$2
mkdir -p "$evidence"
output=$evidence/output.txt
touch "$output"

volume=$(hdiutil attach -nobrowse -readonly "$image" | grep -o '/Volumes/.*')
# In the background, because `open` can wait for an app that never finishes launching.
open -n --stdout "$output" --stderr "$output" "$volume"/*.app &

if swift e2e/mac-window.swift file-organizer; then
  screencapture -x "$evidence/screen.png" || echo "No screenshot: the runner doesn't allow one"
  pkill -x file-organizer
  exit 0
fi

sw_vers
echo "--- What the app printed"
cat "$output"
echo "--- Where it is stuck"
if pid=$(pgrep -x file-organizer); then
  sample "$pid" 2 -file "$evidence/sample.txt" >/dev/null || true
  sed -n '/Call graph/,/Total number/p' "$evidence/sample.txt" | head -80
else
  echo "It is no longer running"
fi
echo "--- What macOS logged"
log show --last 3m --style compact --predicate 'process == "file-organizer"' >"$evidence/log.txt" || true
grep -iE 'error|exception|fault|denied|fail' "$evidence/log.txt" | head -40 || true
echo "--- Crash reports"
for report in ~/Library/Logs/DiagnosticReports/file-organizer*; do
  [ -e "$report" ] && cp "$report" "$evidence/" && head -c 6000 "$report"
done
screencapture -x "$evidence/screen.png" || true
pkill -x file-organizer || true
exit 1

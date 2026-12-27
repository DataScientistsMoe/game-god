#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
output=../Game-God-Builds/GameGod
mkdir -p "$output"
stage=$(mktemp -d "$output/.build.XXXXXX")
trap 'rm -rf "$stage"' EXIT
app="$stage/GameGod.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$stage/GameGod.iconset"
cp macOS/Info.plist "$app/Contents/"
swiftc -target arm64-apple-macosx14.0 -parse-as-library -O macOS/GameGod.swift -o "$app/Contents/MacOS/GameGod"
swift macOS/Icon.swift "$stage/GameGod.iconset"
iconutil -c icns "$stage/GameGod.iconset" -o "$app/Contents/Resources/GameGod.icns"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto "$app" "$output/GameGod.app"

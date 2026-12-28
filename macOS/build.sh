#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --stage ]]; then exec node scripts/build.mjs mac "$@"; fi
stage="$2"
shift 2
[[ "$stage" == "$(cd ../Game-God-Builds && pwd -P)/.building" && -d "$stage" && ! -L "$stage" ]] || exit 1
app="$stage/GameGod/GameGod.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$stage/GameGod.iconset"
cp macOS/Info.plist "$app/Contents/"
swiftc -target arm64-apple-macosx14.0 -parse-as-library -O macOS/GameGod.swift -o "$app/Contents/MacOS/GameGod"
swift macOS/Icon.swift "$stage/GameGod.iconset"
iconutil -c icns "$stage/GameGod.iconset" -o "$app/Contents/Resources/GameGod.icns"
codesign --force --sign - "$app"
codesign --verify --strict "$app"

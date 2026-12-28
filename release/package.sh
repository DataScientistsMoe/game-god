#!/bin/bash
# Ship only the app, its current assets, notices and GameGod's own adapters.
set -euo pipefail
cd "$(dirname "$0")/.."
export COPYFILE_DISABLE=1
if [[ "${1:-}" != --stage ]]; then exec node scripts/build.mjs package "$@"; fi
stage="$2"
shift 2
[[ "$stage" == "$(cd ../Game-God-Builds && pwd -P)/.building" && -d "$stage" && ! -L "$stage" ]] || exit 1
source scripts/tools.sh
b="$(cd ../Game-God-Builds && pwd -P)"
built="$stage/GameGod"
if [[ ! -d "$built" ]]; then built="$b/GameGod"; fi
releases="$stage/Releases"
mkdir -p "$releases"
version=$(node -p 'require("./package.json").version')
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$built/GameGod.app/Contents/Info.plist")" == "$version" ]] ||
  { echo 'Version mismatch. Run npm run release:mac.' >&2; exit 1; }
name="GameGod-$version"
root="$stage/$name"
app="$root/GameGod"
ad="$root/Adapters"
mkdir -p "$app/web/assets" "$ad/PathOfIdle/Mods" "$ad/PathOfIdle/UserData" "$root/Notices"
cp -R "$built/GameGod.app" "$app/"
codesign --verify --strict "$app/GameGod.app"
cp "$built/server.mjs" 启动GameGod.command "$app/"
cp "$built/web/index.html" "$app/web/"
while read -r asset;do
  cp "$built/web$asset" "$app/web/assets/"
done < <(grep -oE '/assets/[a-zA-Z0-9_.-]+' "$app/web/index.html")
cp release/{Setup.command,setup.mjs,START.md} "$root/"
for dir in TwoPointHospital GladiatorManager; do
  mkdir -p "$ad/$dir/BepInEx/plugins"
  cp "$dir"/*.command "$ad/$dir/"
done
for spec in TwoPointHospital:Hospital GladiatorManager:Battle; do
  path="${spec%:*}/BepInEx/plugins/GameGod.${spec#*:}.dll"
  cp "$b/$path" "$ad/$path"
done
for file in Vengeance/Vengeance.dylib Alliance/Alliance.lua Balatro/Balatro.lua Hades/Hades.lua Terraria/GameGod.exe NewsTower/GameGod.News.dll; do
  mkdir -p "$ad/$(dirname "$file")"
  cp "$b/$file" "$ad/$file"
done
farm=StardewValley/Contents/MacOS/Mods/GameGod
mkdir -p "$ad/$farm"
cp "$b/$farm/GameGod.Farm.dll" StardewValley/manifest.json "$ad/$farm/"
cp StardewValley/*.command "$ad/StardewValley/"
cp PathOfIdle/*.command PathOfIdle/melonloader-launch.sh "$ad/PathOfIdle/"
cp PathOfIdle/UserData/Loader.cfg "$ad/PathOfIdle/UserData/"
cp "$b/PathOfIdle/Mods/PathOfIdleGameEditor.dll" "$ad/PathOfIdle/Mods/"
chmod +x "$root/Setup.command" "$app"/*.command "$ad"/*/*.command
for pkg in react react-dom scheduler lucide-react; do
  cp "node_modules/$pkg/LICENSE" "$root/Notices/$pkg.txt"
done
node=node-v22.23.5-darwin-arm64
fetch "$node.tar.gz" "https://nodejs.org/dist/v22.23.5/$node.tar.gz" e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d
archive="$cache/$node.tar.gz"
tar -xzf "$archive" -C "$stage" "$node/bin/node" "$node/LICENSE"
cp "$stage/$node/bin/node" "$app/node"
cp "$stage/$node/LICENSE" "$root/Notices/node.txt"
test -z "$(find "$root" \( -type l -o -name '*.log' -o -name '*.sav' -o -name '*.ggm' -o -name 'Backups' -o -name '.DS_Store' \) -print)"
if LC_ALL=C grep -ralE '/Users/[^/]+/|/Volumes/[^/]+/|/private/tmp/' "$root/Adapters" "$app/web" "$app/server.mjs";then
  echo 'Unexpected local path' >&2;exit 1
fi
cd "$stage"
zip -qrX "$releases/GameGod-macOS-arm64.zip" "$name"
cd "$releases"
unzip -tq GameGod-macOS-arm64.zip
shasum -a 256 GameGod-macOS-arm64.zip > SHA256SUMS.txt
shasum -a 256 -c SHA256SUMS.txt

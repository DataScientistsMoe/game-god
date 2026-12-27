#!/bin/bash
# Ship only the app, its current assets, notices and GameGod's own adapters.
set -euo pipefail
cd "$(dirname "$0")/.."
export COPYFILE_DISABLE=1
b="$(cd ../Game-God-Builds && pwd -P)"
releases="$b/Releases"
mkdir -p "$releases"
stage="$(mktemp -d "$releases/.package.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
version=$(node -p 'require("./package.json").version')
name="GameGod-$version"
root="$stage/$name"
app="$root/GameGod"
ad="$root/Adapters"
mkdir -p "$app/web/assets" "$ad/PathOfIdle/Mods" "$ad/PathOfIdle/UserData" "$root/Notices"
cp -R "$b/GameGod/GameGod.app" "$app/"
codesign --verify --strict "$app/GameGod.app"
cp "$b/GameGod/server.mjs" 启动GameGod.command "$app/"
cp "$b/GameGod/web/index.html" "$app/web/"
while read -r asset;do
  cp "$b/GameGod/web$asset" "$app/web/assets/"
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
archive="$releases/$node.tar.gz"
if [[ ! -f "$archive" ]]; then
  curl -fsSL --retry 2 "https://nodejs.org/dist/v22.23.5/$node.tar.gz" -o "$stage/node.tar.gz"
  archive="$stage/node.tar.gz"
fi
echo "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d  $archive" | shasum -a 256 -c -
tar -xzf "$archive" -C "$stage" "$node/bin/node" "$node/LICENSE"
cp "$stage/$node/bin/node" "$app/node"
cp "$stage/$node/LICENSE" "$root/Notices/node.txt"
test -z "$(find "$root" \( -type l -o -name '*.log' -o -name '*.sav' -o -name '*.ggm' -o -name 'Backups' -o -name '.DS_Store' \) -print)"
if LC_ALL=C grep -ralE '/Users/[^/]+/|/Volumes/[^/]+/|/private/tmp/' "$root/Adapters" "$app/web" "$app/server.mjs";then
  echo 'Unexpected local path' >&2;exit 1
fi
cd "$stage"
zip -qrX GameGod-macOS-arm64.zip "$name"
shasum -a 256 GameGod-macOS-arm64.zip > SHA256SUMS.txt
mkdir -p "$releases/v$version"
mv GameGod-macOS-arm64.zip SHA256SUMS.txt "$releases/v$version/"
echo "$releases/v$version"

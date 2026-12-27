#!/bin/bash
# Build from the user's Steam installation. Never write into the Steam directory.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
builds="$(cd ../Game-God-Builds && pwd)"
target="$builds/StardewValley"
game="${1:-}"
if [[ -z "$game" ]]; then
  game=$(node --input-type=module <<'NODE'
import fs from 'node:fs'
const steam = process.env.HOME + '/Library/Application Support/Steam'
const vdf = fs.readFileSync(steam + '/steamapps/libraryfolders.vdf', 'utf8')
for (const match of vdf.matchAll(/"path"\s+"(\/[^"]+)"/g)) {
  const apps = match[1] + '/steamapps'
  const file = apps + '/appmanifest_413150.acf'
  if (!fs.existsSync(file)) continue
  const manifest = fs.readFileSync(file, 'utf8')
  if (!/"buildid"\s+"16826371"/i.test(manifest) || !/"StateFlags"\s+"4"/i.test(manifest))
    throw Error('Steam Build 已变化或未就绪')
  console.log(apps + '/common/' + manifest.match(/"installdir"\s+"([^"]+)"/)[1])
  break
}
NODE
)
fi
[[ -n "$game" && -f "$game/Contents/MacOS/Stardew Valley.dll" ]] || { echo '找不到星露谷物语，请指定 Steam 游戏目录。' >&2; exit 1; }
game="$(cd "$game" && pwd -P)"
grep -Fq '"Stardew Valley/1.6.15.' "$game/Contents/MacOS/Stardew Valley.deps.json" || { echo '仅验证了 1.6.15。' >&2; exit 1; }
if pgrep -x StardewModdingAPI >/dev/null; then echo '请先退出 SMAPI。' >&2; exit 1; fi
if [[ -e "$target" && ! -f "$target/.gamegod-farm" ]]; then echo "已有其他目录 $target，未更改。" >&2; exit 1; fi
dotnet="${DOTNET:-$builds/PathOfIdle/runtime/dotnet}"
[[ -x "$dotnet" ]] || dotnet="$(command -v dotnet)"
cache="$builds/.farm-tools"
mkdir -p "$cache"
stage=$(mktemp -d "$builds/.farm-build.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
fetch() {
  local dest="$cache/$1"
  if [[ ! -f "$dest" ]]; then
    curl -fSL --retry 2 "$2" -o "$stage/download"
    echo "$3  $stage/download" | shasum -a 256 -c -
    mv "$stage/download" "$dest"
  fi
  echo "$3  $dest" | shasum -a 256 -c -
}
fetch smapi-4.5.2.zip https://github.com/Pathoschild/SMAPI/releases/download/4.5.2/SMAPI-4.5.2-installer.zip dd01ddca7b566bfe0d3b3d2d03833496abc56c53da976241f2ab443f5484acc4
fetch roslyn-4.8.0.zip https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.8.0/microsoft.net.compilers.toolset.4.8.0.nupkg 37333f4f1e2ce55e621355d6da651dc23d4cb5f94a8f76b9478816e87f110ad9
unzip -q "$cache/roslyn-4.8.0.zip" 'tasks/netcore/bincore/*' -d "$stage"
unzip -p "$cache/smapi-4.5.2.zip" '*/internal/macOS/install.dat' > "$stage/smapi.zip"
out="$stage/runner"
bin="$out/Contents/MacOS"
mkdir -p "$out/Contents"
cp -R "$game/Contents/MacOS" "$bin"
cp "$game/Contents/Info.plist" "$out/Contents/"
ln -s "$game/Contents/Resources" "$out/Contents/Resources"
# Isolate the GameGod runner from existing third-party mod files.
if [[ -e "$bin/Mods" || -e "$bin/StardewModdingAPI" ]]; then
  echo '检测到外部 SMAPI 安装。请提供原版游戏目录，以免混载其他模组。' >&2
  exit 1
fi
unzip -oq "$stage/smapi.zip" -d "$bin"
cp "$bin/Stardew Valley.deps.json" "$bin/StardewModdingAPI.deps.json"
mkdir -p "$bin/Mods/GameGod"
cp StardewValley/manifest.json "$bin/Mods/GameGod/"
for dll in "$bin"/{System*.dll,mscorlib.dll,netstandard.dll,MonoGame.Framework.dll,Stardew*.dll,xTile.dll,smapi-internal/SMAPI*.dll,smapi-internal/0Harmony.dll}; do
  printf '%s\n' "-r:\"$dll\""
done > "$stage/refs.rsp"
DOTNET_ROLL_FORWARD=Major "$dotnet" "$stage/tasks/netcore/bincore/csc.dll" -nologo -nullable:enable -langversion:latest \
  -target:library @"$stage/refs.rsp" -out:"$bin/Mods/GameGod/GameGod.Farm.dll" StardewValley/*.cs
cp StardewValley/启动星露谷模组版.command "$out/"
chmod +x "$out/启动星露谷模组版.command" "$bin/StardewModdingAPI"
touch "$out/.gamegod-farm"
if [[ -e "$target" ]]; then
  previous="$builds/StardewValley-$(date +%Y%m%d-%H%M%S)-$$"
  mv "$target" "$previous"
  if ! mv "$out" "$target"; then mv "$previous" "$target"; exit 1; fi
  echo "旧模组目录已保留在 $previous"
else
  mv "$out" "$target"
fi
echo "$target"

#!/bin/bash
# Build from the user's Steam installation. Never write into the Steam directory.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --stage ]]; then exec node scripts/build.mjs farm "$@"; fi
stage="$2"
shift 2
[[ "$stage" == "$(cd ../Game-God-Builds && pwd -P)/.building" && -d "$stage" && ! -L "$stage" ]] || exit 1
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
source scripts/tools.sh
roslyn
fetch smapi-4.5.2.zip https://github.com/Pathoschild/SMAPI/releases/download/4.5.2/SMAPI-4.5.2-installer.zip dd01ddca7b566bfe0d3b3d2d03833496abc56c53da976241f2ab443f5484acc4
unzip -p "$cache/smapi-4.5.2.zip" '*/internal/macOS/install.dat' > "$stage/smapi.zip"
out="$stage/StardewValley"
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

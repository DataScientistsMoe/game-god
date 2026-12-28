#!/bin/bash
# Build an isolated BepInEx runner. The Steam installation is read-only.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --stage ]]; then exec node scripts/build.mjs battle "$@"; fi
stage="$2"
shift 2
[[ "$stage" == "$(cd ../Game-God-Builds && pwd -P)/.building" && -d "$stage" && ! -L "$stage" ]] || exit 1
builds="$(cd ../Game-God-Builds && pwd -P)"
target="$builds/GladiatorManager"
launcher="GladiatorManager/启动角斗士模组版.command"
game="${1:-}"
if [[ -z "$game" ]]; then
  game=$(node --input-type=module -e '
    import fs from "node:fs"
    const steam = process.env.HOME + "/Library/Application Support/Steam"
    const vdf = fs.readFileSync(steam + "/steamapps/libraryfolders.vdf", "utf8")
    for (const match of vdf.matchAll(/"path"\s+"(\/[^"]+)"/g)) {
      const apps = match[1] + "/steamapps"
      if (!fs.existsSync(apps + "/appmanifest_1043260.acf")) continue
      console.log(apps + "/common/Gladiator Guild Manager")
      break
    }
  ')
fi
[[ -n "$game" ]] || { echo '找不到《角斗士公会经理》，请指定 Steam 游戏目录。' >&2; exit 1; }
if [[ -d "$game/Gladiator Manager.app" ]]; then game="$game/Gladiator Manager.app"; fi
app="$(cd "$game" && pwd -P)"
/bin/bash "$launcher" --check-install "$app"
managed="$app/Contents/Resources/Data/Managed"
[[ -f "$managed/Assembly-CSharp.dll" ]] || { echo '未找到游戏程序集。' >&2; exit 1; }
if [[ -L "$target" || ( -e "$target" && ! -f "$target/.gamegod-battle" ) ]]; then
  echo "已有其他目录 $target，未更改。" >&2
  exit 1
fi
dotnet="${DOTNET:-$builds/PathOfIdle/runtime/dotnet}"
[[ -x "$dotnet" ]] || dotnet="$(command -v dotnet)"
source scripts/tools.sh
out="$stage/GladiatorManager"
roslyn
bepinex
mkdir -p "$out/BepInEx/plugins"
for dll in "$managed"/{System*.dll,mscorlib.dll,UnityEngine*.dll,Assembly-CSharp*.dll} "$out/BepInEx/core/"{BepInEx,0Harmony}.dll; do
  printf '%s\n' "-r:\"$dll\""
done > "$stage/refs.rsp"
DOTNET_ROLL_FORWARD=Major "$dotnet" "$stage/tasks/netcore/bincore/csc.dll" -nologo -nostdlib -langversion:latest \
  -target:library -nowarn:0649 @"$stage/refs.rsp" -out:"$out/BepInEx/plugins/GameGod.Battle.dll" GladiatorManager/*.cs
cp "$launcher" "$out/"
chmod +x "$out/启动角斗士模组版.command" "$out/run_bepinex.sh"
ln -s "$app" "$out/Gladiator Manager.app"
touch "$out/.gamegod-battle"
/bin/bash "$out/启动角斗士模组版.command" --check-install "$out/Gladiator Manager.app"

#!/bin/bash
# Build an isolated BepInEx runner. The Steam installation is read-only.
set -euo pipefail
cd "$(dirname "$0")/.."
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
cache="$builds/.hospital-tools"
mkdir -p "$cache"
stage=$(mktemp -d "$builds/.battle-build.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT

fetch() {
  local dest="$1"
  if [[ ! -f "$dest" ]]; then
    curl -fSL --retry 2 "$2" -o "$stage/download"
    echo "$3  $stage/download" | shasum -a 256 -c -
    mv "$stage/download" "$dest"
  fi
  echo "$3  $dest" | shasum -a 256 -c -
}
bep="$cache/bepinex-5.4.23.6.zip"
roslyn="$builds/.farm-tools/roslyn-4.8.0.zip"
if [[ ! -f "$roslyn" ]]; then roslyn="$cache/roslyn-4.8.0.zip"; fi
fetch "$bep" https://github.com/BepInEx/BepInEx/releases/download/v5.4.23.6/BepInEx_macos_universal_5.4.23.6.zip 2e711e21f6570da964fce4654b1976500dbe043f61778bce0008500078564638
fetch "$roslyn" https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.8.0/microsoft.net.compilers.toolset.4.8.0.nupkg 37333f4f1e2ce55e621355d6da651dc23d4cb5f94a8f76b9478816e87f110ad9
out="$stage/runner"
unzip -q "$roslyn" 'tasks/netcore/bincore/*' -d "$stage"
unzip -q "$bep" -d "$out"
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
if [[ -e "$target" ]]; then
  previous="$builds/GladiatorManager-$(date +%Y%m%d-%H%M%S)-$$"
  mv "$target" "$previous"
  if ! mv "$out" "$target"; then mv "$previous" "$target"; exit 1; fi
  echo "旧模组目录已保留在 $previous"
else
  mv "$out" "$target"
fi
echo "$target"

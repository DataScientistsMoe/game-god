#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --stage ]]; then exec node scripts/build.mjs workshop "$@"; fi
stage="$2"
shift 2
[[ "$stage" == "$(cd ../Game-God-Builds && pwd -P)/.building" && -d "$stage" && ! -L "$stage" ]] || exit 1
builds="$(cd ../Game-God-Builds && pwd -P)"
games="${STEAM_COMMON:-/Volumes/WorkSDD/SteamLibrary/steamapps/common}"
dotnet="${DOTNET:-$builds/PathOfIdle/runtime/dotnet}"
[[ -x "$dotnet" ]] || dotnet="$(command -v dotnet)"
source scripts/tools.sh
roslyn
mkdir -p "$stage/NewsTower" "$stage/Terraria" "$stage/Hades"
csc=("$dotnet" "$stage/tasks/netcore/bincore/csc.dll" -nologo -nostdlib -langversion:latest)
r="$games/Terraria/Terraria.app/Contents/Resources"
"${csc[@]}" -target:exe -out:"$stage/Terraria/GameGod.exe" -r:"$r"/{mscorlib.dll,System.dll,System.Core.dll,Terraria.exe,FNA.dll} Workshop/{Channel,Terraria}.cs
r="$games/News Tower/News Tower.app/Contents/Resources/Data/Managed"
"${csc[@]}" -target:library -out:"$stage/NewsTower/GameGod.News.dll" -r:"$r"/{mscorlib.dll,System.dll,System.Core.dll,NewsTower.dll,UnityEngine.dll,UnityEngine.CoreModule.dll,netstandard.dll} Workshop/{Channel,NewsTower}.cs
test -s "$stage/NewsTower/GameGod.News.dll" && test -s "$stage/Terraria/GameGod.exe" || exit 1
cp Workshop/Hades.lua "$stage/Hades/"
mkdir -p "$stage/Balatro" "$stage/Alliance" "$stage/Vengeance"
clang++ -std=c++17 -arch arm64 -dynamiclib -install_name @rpath/Vengeance.dylib -undefined dynamic_lookup -framework Cocoa Workshop/Vengeance.mm -o "$stage/Vengeance/Vengeance.dylib"
cat Workshop/Balatro.lua Workshop/BalatroAchievements.lua > "$stage/Balatro/Balatro.lua"
cp Workshop/Alliance.lua "$stage/Alliance/"
for name in Hades Terraria NewsTower Balatro Alliance Vengeance; do
  touch "$stage/$name/.gamegod-ready"
done

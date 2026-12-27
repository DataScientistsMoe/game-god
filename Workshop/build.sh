#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
builds="$(cd ../Game-God-Builds && pwd -P)"
games="${STEAM_COMMON:-/Volumes/WorkSDD/SteamLibrary/steamapps/common}"
dotnet="${DOTNET:-$builds/PathOfIdle/runtime/dotnet}"
[[ -x "$dotnet" ]] || dotnet="$(command -v dotnet)"
stage=$(mktemp -d "$builds/.workshop.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
cache="$builds/.workshop-tools"
mkdir -p "$cache"
fetch() {
  local dst="$cache/$1"
  if [[ ! -f "$dst" ]]; then
    if [[ -f "$builds/$4/$1" ]]; then cp "$builds/$4/$1" "$stage/download"
    else curl -fsSL --retry 2 "$2" -o "$stage/download"; fi
    echo "$3  $stage/download" | shasum -a 256 -c -
    mv "$stage/download" "$dst"
  fi
  echo "$3  $dst" | shasum -a 256 -c -
}
fetch roslyn-4.8.0.zip https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.8.0/microsoft.net.compilers.toolset.4.8.0.nupkg 37333f4f1e2ce55e621355d6da651dc23d4cb5f94a8f76b9478816e87f110ad9 .farm-tools
unzip -q "$cache/roslyn-4.8.0.zip" 'tasks/netcore/bincore/*' -d "$stage"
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
cp Workshop/Balatro.lua "$stage/Balatro/"
cp Workshop/Alliance.lua "$stage/Alliance/"
for name in Hades Terraria NewsTower Balatro Alliance Vengeance; do
  dest="$builds/$name"
  if [[ -e "$dest" || -L "$dest" ]]; then
    [[ ! -L "$dest" && -f "$dest/.gamegod-ready" ]] || exit 1
    mv "$dest" "$dest-$(date +%Y%m%d-%H%M%S)-$$"
  fi
  touch "$stage/$name/.gamegod-ready"
  mv "$stage/$name" "$dest"
done

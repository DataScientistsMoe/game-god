#!/bin/bash
# Rebuild only GameGod's mod for an existing MelonLoader 0.7.5 installation.
set -euo pipefail
cd "$(dirname "$0")/.."
builds="$(cd ../Game-God-Builds && pwd -P)"
home="$builds/PathOfIdle"
loader="$home/MelonLoader"
if /usr/bin/pgrep -x PathOfIdle >/dev/null; then
  echo "请先退出放置之路。" >&2
  exit 1
else
  [[ $? == 1 ]] || exit 1
fi
app="$(cd "$home/PathOfIdle.app" && pwd -P)"
grep -Eq '"buildid"[[:space:]]+"27492202"' "$app/../../../appmanifest_4243990.acf" ||
  { echo "请核对游戏版本，需要 Build 27492202。" >&2; exit 1; }
stage="$(mktemp -d "$builds/.idle-build.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
cache="$builds/.farm-tools/roslyn-4.8.0.zip"
if [[ ! -f "$cache" ]]; then
  cache="$stage/roslyn.zip"
  curl -fSL --retry 2 https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.8.0/microsoft.net.compilers.toolset.4.8.0.nupkg -o "$cache"
fi
echo "37333f4f1e2ce55e621355d6da651dc23d4cb5f94a8f76b9478816e87f110ad9  $cache" | shasum -a 256 -c -
unzip -q "$cache" 'tasks/netcore/bincore/*' -d "$stage"
for lib in "$home"/runtime/shared/Microsoft.NETCore.App/6.*/*.dll \
  "$loader"/net6/{MelonLoader,Il2CppInterop.Runtime,0Harmony}.dll \
  "$loader"/Il2CppAssemblies/{Assembly-CSharp,Il2Cppmscorlib,Il2CppSystem,UnityEngine.*}.dll; do
  printf '%s\n' "-r:\"$lib\""
done > "$stage/references.rsp"
mod=PathOfIdleGameEditor.dll
"$home/runtime/dotnet" "$stage/tasks/netcore/bincore/csc.dll" -nologo -nullable:enable \
  @"$stage/references.rsp" -target:library -out:"$stage/$mod" \
  PathOfIdle/Source/{PathOfIdleGameEditor,BattleMultipliers,Perfect*,Progress*}.cs
if [[ -f "$home/Mods/$mod" ]]; then
  mkdir -p "$builds/Backups/PathOfIdle-plugins"
  cp "$home/Mods/$mod" "$builds/Backups/PathOfIdle-plugins/$(date +%Y%m%d-%H%M%S)-$$-$mod"
fi
mv "$stage/$mod" "$home/Mods/$mod"
echo "$home/Mods/$mod"

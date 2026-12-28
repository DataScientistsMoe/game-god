#!/bin/bash
# Rebuild only GameGod's mod for an existing MelonLoader 0.7.5 installation.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != --stage ]]; then exec node scripts/build.mjs idle "$@"; fi
stage="$2"
shift 2
[[ "$stage" == "$(cd ../Game-God-Builds && pwd -P)/.building" && -d "$stage" && ! -L "$stage" ]] || exit 1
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
source scripts/tools.sh
roslyn
for lib in "$home"/runtime/shared/Microsoft.NETCore.App/6.*/*.dll \
  "$loader"/net6/{MelonLoader,Il2CppInterop.Runtime,0Harmony}.dll \
  "$loader"/Il2CppAssemblies/{Assembly-CSharp,Il2Cppmscorlib,Il2CppSystem,UnityEngine.*}.dll; do
  printf '%s\n' "-r:\"$lib\""
done > "$stage/references.rsp"
mod=PathOfIdleGameEditor.dll
mkdir -p "$stage/PathOfIdle/Mods"
cp PathOfIdle/melonloader-launch.sh PathOfIdle/启动放置之路模组版.command "$stage/PathOfIdle/"
chmod +x "$stage/PathOfIdle/"{melonloader-launch.sh,启动放置之路模组版.command}
"$home/runtime/dotnet" "$stage/tasks/netcore/bincore/csc.dll" -nologo -nullable:enable \
  @"$stage/references.rsp" -target:library -out:"$stage/PathOfIdle/Mods/$mod" \
  PathOfIdle/Source/{PathOfIdleGameEditor,BattleMultipliers,Perfect*,Progress*}.cs

#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
fail() { echo "$*" >&2; exit 1; }

# Check the physical Steam installation behind our link, both at build time
# and on every launch. Do not load the plugin after an untested game update.
if [[ "${1:-}" == --check-install ]]; then
  app="${2:-}"
else
  [[ -L ./TPH.app ]] || fail '模组目录缺少原版链接，请重新构建。'
  app=./TPH.app
fi
[[ -x "$app/Contents/MacOS/Two Point Hospital" ]] || fail '找不到《双点医院》，请检查 Steam 游戏库和外置盘。'
app="$(cd "$app" && pwd -P)"
apps="$(cd "$app/../../.." && pwd -P)"
manifest="$apps/appmanifest_535930.acf"
[[ -r "$manifest" && "$app" == "$apps/common/TPH/TPH.app" ]] &&
  grep -Eiq '^[[:space:]]*"appid"[[:space:]]+"535930"' "$manifest" &&
  grep -Eiq '^[[:space:]]*"installdir"[[:space:]]+"TPH"' "$manifest" &&
  grep -Eiq '^[[:space:]]*"StateFlags"[[:space:]]+"4"' "$manifest" &&
  grep -Eiq '^[[:space:]]*"buildid"[[:space:]]+"20226401"' "$manifest" ||
  fail 'Steam 安装未就绪或版本已变化，仅支持《双点医院》Build 20226401。'
running() {
  if /usr/bin/pgrep "$@" >/dev/null; then return 0; else
    [[ $? == 1 ]] || fail '无法检查游戏进程，请确认有权限查看进程列表。'
    return 1
  fi
}
if running -x 'Two Point Hospital' || running -f '/Contents/MacOS/Two Point Hospital( |$)'; then
  fail '《双点医院》已在运行，请先从游戏内正常退出。'
fi
if [[ "${1:-}" == --check-install ]]; then exit 0; fi
if ! running -ix steam_osx && ! running -ix Steam; then
  fail '请先打开 Steam 并登录，再打开模组版。'
fi
[[ -f ./BepInEx/plugins/GameGod.Hospital.dll && -f ./run_bepinex.sh && -f ./libdoorstop.dylib ]] ||
  fail '模组文件缺失，请重新构建。'
export SteamAppId=535930 SteamGameId=535930
exec /bin/bash run_bepinex.sh ./TPH.app

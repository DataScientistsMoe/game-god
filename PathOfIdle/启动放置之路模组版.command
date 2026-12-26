#!/bin/bash
set -euo pipefail

install_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
cd "$install_dir"

if [[ ! -x ./PathOfIdle.app/Contents/MacOS/PathOfIdle ]]; then
    printf '%s\n' '找不到《放置之路》。请确认 WorkSDD 已连接，且游戏仍在原 Steam 安装位置。' >&2
    exit 1
fi

if /usr/bin/pgrep -x PathOfIdle >/dev/null; then
    printf '%s\n' '《放置之路》已在运行。请先从游戏内正常退出，再打开模组版。' >&2
    exit 1
fi

if ! /usr/bin/pgrep -ix steam_osx >/dev/null && ! /usr/bin/pgrep -ix Steam >/dev/null; then
    printf '%s\n' '请先打开 Steam 并登录，再打开模组版。' >&2
    exit 1
fi

export SteamAppId=4243990 SteamGameId=4243990
export DOTNET_ROOT="$install_dir/runtime" DOTNET_ROOT_X64="$install_dir/runtime"
export MELONLOADER_NO_TERMINAL=1
export PATH_OF_IDLE_MOD_HOME="$install_dir"

exec /bin/bash ./melonloader-launch.sh ./PathOfIdle.app --melonloader.basedir "$install_dir" -logFile "$install_dir/Player.log"

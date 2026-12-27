#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
exec > launch.log 2>&1
if pgrep -x 'Stardew Valley' >/dev/null || pgrep -x StardewModdingAPI >/dev/null; then
  echo '游戏已在运行。'
  exit 1
fi
export XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
mkdir -p "$XDG_CONFIG_HOME"
cd Contents/MacOS
exec ./StardewModdingAPI --no-terminal

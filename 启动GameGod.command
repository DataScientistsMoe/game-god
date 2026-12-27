#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -f package.json && ! -f server.mjs ]]; then
  cd ../Game-God-Builds/GameGod
fi
if [[ -x ./node ]]; then exec ./node server.mjs --open; fi
exec node server.mjs --open

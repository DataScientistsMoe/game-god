#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
exec ./GameGod/node ./setup.mjs

#!/bin/bash
set -euo pipefail
src="$1"
dest="$2"
mkdir -p "$dest/assets"
cp "$src/index.html" "$dest/"
# Vite emits lazy imports separately. Only the entry chunks appear in index.html.
for asset in "$src"/assets/*; do
  [[ -f "$asset" && ! -L "$asset" && "${asset##*/}" =~ ^[a-zA-Z0-9_.-]+-[a-zA-Z0-9_-]+\.(js|css|svg)$ ]] ||
    { echo "Unexpected web asset: $asset" >&2; exit 1; }
  cp "$asset" "$dest/assets/"
done

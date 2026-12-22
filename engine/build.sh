#!/bin/bash
# Rebuild engine/dist from the bundled nec2c source. Needs Emscripten (emcc) on PATH.
# Source: github.com/KJ7LNW/nec2c commit 55be1e0. Tested with Emscripten 3.1.6.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp -r nec2c/. "$work/"
for p in patches/*.patch; do patch -s -d "$work" -p1 < "$p"; done
mkdir -p dist
out="$PWD/dist"; entry="$PWD/entry.c"
cd "$work"
emcc -O3 -w -DPACKAGE_STRING='"nec2c 1.3"' -Dmain=nec_main -I. \
  main.c calculations.c fields.c geometry.c ground.c input.c matrix.c misc.c \
  network.c radiation.c shared.c somnec.c "$entry" -lm \
  -sMODULARIZE=1 -sEXPORT_NAME=createNec2c -sALLOW_MEMORY_GROWTH=1 \
  -sEXPORTED_FUNCTIONS=_nec_run -sEXPORTED_RUNTIME_METHODS=FS --no-entry \
  -o "$out/nec2c.js"
mv "$out/nec2c.js" "$out/nec2c.cjs"
ls -l "$out"

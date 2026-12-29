#!/usr/bin/env bash
# Bundles one calibration script with esbuild (route-gen's imports have no extensions) and runs it
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="${CALIBRATE_DATA:-$ROOT/tools/calibrate/data}"
OUT="$DATA/.build"
mkdir -p "$OUT"
"$ROOT/node_modules/.pnpm/node_modules/esbuild/bin/esbuild" "$ROOT/tools/calibrate/$1.ts" --bundle --platform=node --format=esm --outfile="$OUT/$1${OUT_TAG:-}.mjs" --log-level=warning
PROFILE="${PROFILE:-}" CALIBRATE_DATA="$DATA" nice -n 10 node "$OUT/$1${OUT_TAG:-}.mjs"

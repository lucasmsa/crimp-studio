#!/usr/bin/env bash
# Verifies and compiles every project under projects/ with the rive CLI, copies
# each .riv to <out-dir>/<moment>/<project>.riv (default: ./out), and copies the
# shipped moments to apps/web/public/rive/<moment>.riv. Hero options stay in out/.
#   python3 gen_moments.py && ./build.sh [out-dir] [--verify-only]
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-out}"
MODE="${2:-}"
APP_DIR="../../apps/web/public/rive"
status=0
for dir in projects/*/; do
  project="$(basename "$dir")"
  if ! rive "projects/$project" --verify >"projects/$project/verify.log" 2>&1; then
    echo "FAIL $project"; sed -n '1,12p' "projects/$project/verify.log"; status=1; continue
  fi
  if [ "$MODE" = "--verify-only" ]; then echo "ok   $project"; continue; fi
  rive "projects/$project" --once >"projects/$project/build.log" 2>&1 || { echo "FAIL build $project"; tail -5 "projects/$project/build.log"; status=1; continue; }
  moment="$(python3 -c "import sys; from gen_moments import moment_of; print(moment_of(sys.argv[1]))" "$project")"
  mkdir -p "$OUT/$moment"
  cp "projects/$project/build/$project.riv" "$OUT/$moment/$project.riv"
  if [ "$moment" != "hero" ]; then
    mkdir -p "$APP_DIR"
    cp "projects/$project/build/$project.riv" "$APP_DIR/$moment.riv"
  fi
  printf 'ok   %-24s %6d bytes\n' "$project" "$(wc -c <"$OUT/$moment/$project.riv")"
done
if [ "$MODE" != "--verify-only" ] && [ "$OUT" = "out" ] && [ $status -eq 0 ]; then python3 sync_readme_sizes.py; fi
exit $status

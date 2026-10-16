#!/usr/bin/env bash
# Verifies and compiles every project under candidates/ with the rive CLI and
# copies each .riv to <out-dir>/<moment>/<project>.riv (default: ./out).
#   python3 gen_moments.py && ./build.sh [out-dir] [--verify-only]
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-out}"
MODE="${2:-}"
status=0
for dir in candidates/*/; do
  project="$(basename "$dir")"
  if ! rive "candidates/$project" --verify >"candidates/$project/verify.log" 2>&1; then
    echo "FAIL $project"; sed -n '1,12p' "candidates/$project/verify.log"; status=1; continue
  fi
  if [ "$MODE" = "--verify-only" ]; then echo "ok   $project"; continue; fi
  rive "candidates/$project" --once >"candidates/$project/build.log" 2>&1 || { echo "FAIL build $project"; tail -5 "candidates/$project/build.log"; status=1; continue; }
  moment="$(python3 -c "import sys; from gen_moments import moment_of; print(moment_of(sys.argv[1]))" "$project")"
  mkdir -p "$OUT/$moment"
  cp "candidates/$project/build/$project.riv" "$OUT/$moment/$project.riv"
  printf 'ok   %-24s %6d bytes\n' "$project" "$(wc -c <"$OUT/$moment/$project.riv")"
done
if [ "$MODE" != "--verify-only" ] && [ "$OUT" = "out" ] && [ $status -eq 0 ]; then python3 sync_readme_sizes.py; fi
exit $status

#!/usr/bin/env bash
# ./check.sh <target> [--param fix=imports,comments]
# Runs the checker in an isolated HOME, prints the violations and notes, and
# exits 1 when any are left. The raw jsonl goes to .iso/last.jsonl.
set -uo pipefail
source "$(dirname "$0")/env.sh"
target="${1:?target}"; shift
out="$ISO/last.jsonl"
check "$target" "$out" "$@"
node "$CHECK_DIR/tests/report.mjs" "$out"

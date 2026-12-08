#!/usr/bin/env bash
# ./typecheck.sh: typechecks the checker against the vendored 2.1 types (types/, see types/PROVENANCE).
# Uses $TSC, else .iso/typescript (a local TypeScript copied in; nothing is installed).
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
tsc="${TSC:-$dir/.iso/typescript/bin/tsc}"
[[ -e "$tsc" ]] || { echo "no TypeScript at $tsc: set TSC or copy one into .iso/typescript" >&2; exit 2; }
node "$tsc" -p "$dir/tsconfig.json"

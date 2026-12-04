# Source me. Isolates codemod runs of the checker: temp HOME, XDG dirs, run
# store and caches under tools/check-models/.iso, telemetry off, no hooks.
CHECK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
export CHECK_DIR
export CODEMOD_BIN="${CODEMOD_BIN:-$CHECK_DIR/.iso/codemod}"
export ISO="$CHECK_DIR/.iso"
mkdir -p "$ISO/home" "$ISO/runs" "$ISO/tmp"
export HOME="$ISO/home"
export XDG_DATA_HOME="$HOME/.local/share" XDG_CONFIG_HOME="$HOME/.config"
export XDG_CACHE_HOME="$HOME/.cache" XDG_STATE_HOME="$HOME/.local/state"
export TMPDIR="$ISO/tmp" CODEMOD_RUN_STORE_DIR="$ISO/runs" npm_config_cache="$ISO/npm-cache"
export DO_NOT_TRACK=1 DISABLE_ANALYTICS=1 CODEMOD_LAUNCHER=0 CI=1 NO_COLOR=1 HUSKY=0
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null

# check <target> <out.jsonl> [--param k=v ...]: run the checker on a target, jsonl to a file.
check() {
  local target="$1" out="$2"; shift 2
  "$CODEMOD_BIN" --disable-analytics workflow run -w "$CHECK_DIR/workflow.ts" \
    --target "$target" --no-interactive --format jsonl "$@" >"$out" 2>"$out.stderr"
}

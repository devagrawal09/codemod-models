#!/usr/bin/env bash
# Runs the migration on a Next.js app checkout and checks the result: the app's own tests before and after,
# type errors, the build, and its pages loaded as a browser would (scripts/check-pages.mjs).
#
# usage: try-on-app.sh <app conf> [stage...]
# The conf is a shell file that sets:
#   REPO   the app's git checkout (reset to its upstream branch first)
#   APP    the Next.js app's directory inside REPO (default .)
#   NEXT15 1 when the app is on Next 13 to 15: it's declared Next 15 and runs the 15-to-16 codemod first
#   ENV    a file of KEY=value lines the server and the tests read (optional)
#   TEST   the app's test command, run in APP (optional)
#   INSTALL   the install command, run in REPO (default: the lockfile's package manager's install)
#   PREBUILD  a command run in APP before the build (optional)
#   PAGES  the paths the page check loads (default /)
# Stages, in their default order: reset install test-before migrate install tsr prebuild tsc build pages test-after
# CODEMOD names the codemod CLI (default codemod); LOGS the directory for each stage's log (default /tmp/try-on-app/<repo>).
set -u
CONF=$1; shift
APP=. NEXT15=0 ENV= TEST= INSTALL= PREBUILD= PAGES=/
. "$CONF"
STAGES=${*:-reset install test-before migrate install tsr prebuild tsc build pages test-after}
HERE=$(cd "$(dirname "$0")" && pwd)
WORKFLOW=$(cd "$HERE/../.." && pwd)
CODEMOD=${CODEMOD:-codemod}
LOGS=${LOGS:-/tmp/try-on-app/$(basename "$REPO")}
PORT=${PORT:-3123}
mkdir -p "$LOGS"

timed() {
  local log=$1; shift
  local start=$(date +%s.%N)
  "$@" > "$log" 2>&1
  local rc=$?
  printf "%.1fs rc=%d\n" "$(echo "$(date +%s.%N) - $start" | bc)" $rc
  return $rc
}
with_env() { (set -a; [ -n "$ENV" ] && . "$ENV"; set +a; "$@"); }
summary() { grep -E "Tests? +[0-9]+ (passed|failed)|Tests +[0-9]+|[0-9]+ (passing|failing)|^# (pass|fail)" "$1" | tail -2 | tr -s ' ' | paste -sd ';' -; }

cd "$REPO"
pm=npm; [ -f pnpm-lock.yaml ] && pm=pnpm; [ -f yarn.lock ] && pm=yarn; { [ -f bun.lock ] || [ -f bun.lockb ]; } && pm=bun
for stage in $STAGES; do
  case $stage in
    reset) (git reset -q --hard "@{u}" 2>/dev/null || git reset -q --hard) && git clean -qfdx -e /node_modules; rm -rf "$APP/.output" ;;
    install) echo -n "install: "; timed "$LOGS/install.log" bash -c "${INSTALL:-$pm install}" ;;
    test-before | test-after)
      [ -z "$TEST" ] && { echo "$stage: no test command"; continue; }
      echo -n "$stage: "; (cd "$APP" && timed "$LOGS/$stage.log" bash -c "$TEST"); echo "  $(summary "$LOGS/$stage.log")" ;;
    migrate)
      if [ "$NEXT15" = 1 ]; then
        node -e 'const f="package.json",p=require("./"+f);for(const s of ["dependencies","devDependencies"])if(p[s]?.next)p[s].next="^15.0.0";require("fs").writeFileSync(f,JSON.stringify(p,null,2)+"\n")'
        git add -A && git -c user.name=try -c user.email=try@localhost commit -q --no-verify -m "declare Next.js 15"
        echo -n "15-to-16: "; timed "$LOGS/15-to-16.log" $CODEMOD workflow run -w "$WORKFLOW/../next/15-to-16" -t . --no-interactive
      fi
      # The workflows refuse to write over uncommitted changes; the install may have touched the lockfile.
      git add -A && git -c user.name=try -c user.email=try@localhost commit -q --no-verify -m "before the migration" >/dev/null
      echo -n "migrate: "
      if [ "$APP" = . ]; then timed "$LOGS/migrate.log" $CODEMOD workflow run -w "$WORKFLOW" -t . --no-interactive
      else timed "$LOGS/migrate.log" $CODEMOD workflow run -w "$WORKFLOW" -t . --param "app=$APP" --no-interactive; fi ;;
    tsr) echo -n "tsr: "; (cd "$APP" && timed "$LOGS/tsr.log" npx tsr generate) ;;
    tsc) echo -n "tsc: "; (cd "$APP" && timed "$LOGS/tsc.log" npx tsc --noEmit -p .); echo "  $(grep -c 'error TS' "$LOGS/tsc.log") type errors" ;;
    prebuild) [ -n "$PREBUILD" ] && { echo -n "prebuild: "; (cd "$APP" && timed "$LOGS/prebuild.log" with_env bash -c "$PREBUILD"); } ;;
    build) echo -n "build: "; (cd "$APP" && timed "$LOGS/build.log" with_env npx vite build) ;;
    pages)
      (cd "$APP" && PORT=$PORT with_env node .output/server/index.mjs > "$LOGS/server.log" 2>&1 &)
      for _ in $(seq 1 30); do curl -s -o /dev/null "localhost:$PORT/" && break; sleep 1; done
      echo "pages:"
      node --experimental-vm-modules --no-warnings "$HERE/check-pages.mjs" "http://localhost:$PORT" $PAGES --json "$LOGS/pages.json" | sed 's/^/  /'
      # The server may hold open connections past its graceful stop.
      pkill -f "node .output/server/index.mjs" 2>/dev/null
      for _ in $(seq 1 10); do pgrep -f "node .output/server/index.mjs" >/dev/null || break; sleep 1; done
      pkill -9 -f "node .output/server/index.mjs" 2>/dev/null; true ;;
    *) echo "unknown stage $stage"; exit 2 ;;
  esac
done

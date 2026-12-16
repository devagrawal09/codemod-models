#!/bin/bash
set -e
ROOT=$PWD
app=$1
log="$ROOT/_battle/logs/$app-${RUNTIME_REPLAY_LABEL:-runtime-assets}"
cli="${CODEMOD_CLI:-$ROOT/_battle/tools/codemod-2.3.0/codemod}"
disk() { df -g /; test "$(df -g / | awk 'NR==2 {print $4}')" -ge 22; }
git rev-parse HEAD > "$log-head"
git diff --binary HEAD > "$log-model.diff"
export CI=true NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 HUSKY=0 npm_config_cache="$ROOT/_battle/trace-app-npm-cache"
case "$app" in
  workout-cool)
    source _battle/workout-env.sh
    pin=960055dc09a2; app_subdir=.; urls="$ROOT/_battle/workout.urls"; params=(--param install=false)
    export PNPM_CONFIG_STORE_DIR="$ROOT/_battle/trace-workout-store" PROBE_TIMEOUT=45
    ;;
  nodejs-org)
    pin=41d716f0c7d9; app_subdir=apps/site; urls="$ROOT/_battle/node.urls"; params=()
    export NEXT_PUBLIC_STATIC_EXPORT=true NEXT_PUBLIC_BASE_PATH=/nodejs-website
    export PNPM_CONFIG_STORE_DIR="$ROOT/_battle/standalone-node-store" PROBE_TIMEOUT=30
    ;;
  *) exit 2;;
esac
disk
# Build outside the model repo's ancestor node_modules, so the same-path
# runner cannot accidentally reach the model's dependencies.
scratch="$(mktemp -d "${TMPDIR:-/tmp}/next-start-replay.XXXXXX")"
work="$scratch/$app-traced-final-isolation-build"
trap 'cd "$ROOT"; rm -rf "$scratch"; df -g /' EXIT
# Resolve macOS's /var symlink before building, then reuse this physical path.
work="$(cd "$scratch" && pwd -P)/${work##*/}"
site="$work/$app_subdir"
git clone -q "$ROOT/_battle/apps/$app-next" "$work"
git -C "$work" -c advice.detachedHead=false checkout -q --detach "$pin"
docker_args=()
if [ "$app" = nodejs-org ] && [ "${RUNTIME_DOCKER_CONTROL:-0}" = 1 ]; then
  cp "$ROOT/_battle/node-standalone-control.Dockerfile" "$work/Dockerfile.standalone-control"
  params+=(--allow-dirty)
  docker_args=("$work/Dockerfile.standalone-control")
fi
disk
"$cli" workflow run -w "$ROOT/packages/next-16-to-tanstack-start-1" -t "$work" --disable-analytics "${params[@]}" > "$log-workflow.log" 2>&1
id=$(sed -nE 's/.*workflow status --id ([0-9a-f-]{36}) --format.*/\1/p' "$log-workflow.log" | tail -1)
"$cli" workflow status --id "$id" --format json --disable-analytics > "$log-output.json"
cd "$work"
disk
pnpm install --frozen-lockfile --ignore-scripts > "$log-install.log" 2>&1
if [ "$app" = workout-cool ]; then
  pnpm prisma generate > "$log-prisma.log" 2>&1
  pnpm exec tsr generate > "$log-tsr.log" 2>&1
else
  disk
  pnpm --filter @node-core/ui-components --filter @node-core/rehype-shiki build > "$log-workspace-build.log" 2>&1
  cd "$site"
  pnpm build:blog-data > "$log-blog-data.log" 2>&1
fi
cd "$site"
if [ "$app" = nodejs-org ] && [ "${RUNTIME_TREES_EXPECT_LIMIT:-0}" = 1 ]; then
  disk
  if pnpm exec vite build > "$log-default-build.log" 2>&1; then
    echo "nodejs.org default build unexpectedly succeeded" >&2
    exit 1
  fi
  grep -F 'not copied pages: 1296 files' "$log-default-build.log" | grep -F 'runtimeFiles.maxFilesPerDirectory is 256'
fi
if [ "$app" = nodejs-org ] && [ "${RUNTIME_TREES_OVERRIDE:-0}" = 1 ]; then
  cp vite.config.* "$log-vite-default.txt"
  perl -0pi -e 's/maxFilesPerDirectory: 256/maxFilesPerDirectory: 1500/;s/include: \[\] as string\[\]/include: ["snippets\/**\/*.bash"] as string[]/' vite.config.*
  diff -u "$log-vite-default.txt" vite.config.* > "$log-vite-override.diff" || test $? -eq 1
fi
cp vite.config.* "$log-vite-config.txt"
disk
pnpm exec vite build > "$log-build.log" 2>&1
rg --files-with-matches --fixed-strings --glob '*.mjs' --glob '*.json' "$work" .output/server \
  > "$log-build-path-references.txt" || test "$?" -eq 1
if [ -d .output/runtime-files ]; then find .output/runtime-files -type f | sort > "$log-copied-content.txt"; fi
if [ -d .output/server/node_modules/typescript/lib ]; then ls .output/server/node_modules/typescript/lib > "$log-typescript-lib.txt"; fi
python3 "$ROOT/_battle/probe.py" "$log-in-checkout.jsonl" "$urls" node .output/server/index.mjs
cd "$ROOT"
disk
if [ "${#docker_args[@]}" -gt 0 ]; then cp "${docker_args[0]}" "$log-rewritten.Dockerfile"; fi
python3 "$ROOT/_battle/final-isolated.py" "$work" "$site/.output" "$ROOT/_battle/probe.py" "$urls" "$log-output-only.jsonl" "${docker_args[@]}"

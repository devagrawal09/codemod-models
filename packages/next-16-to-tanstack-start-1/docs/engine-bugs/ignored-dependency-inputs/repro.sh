#!/bin/bash
# A local, disposable Git fixture; no installs, network or app code.
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
cli=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
fixture=$(mktemp -d "$root/.fixture.XXXXXX")
trap 'rm -rf "$fixture"' EXIT
mkdir -p "$fixture/packages/site"
git -C "$fixture" init -q --template=
printf '%s\n' '{"name":"fixture"}' > "$fixture/package.json"
printf '%s\n' '{"name":"fixture-site","dependencies":{"next":"catalog:"}}' > "$fixture/packages/site/package.json"
printf '%s\n' 'packages:' '  - packages/*' 'catalog:' '  next: ^16.2.0' > "$fixture/pnpm-workspace.yaml"

run() {
  local mode=$1 lock=$2
  shift 2
  printf '%s\n' "$@" > "$fixture/.gitignore"
  printf '\n%s (%s)\n' "$mode" "$lock"
  "$cli" workflow run -w "$root/workflow" -t "$fixture" \
    --param "lock=$lock" --allow-dirty --disable-analytics --format jsonl |
    jq -ce 'select(.event == "run_finished") | .output'
}

"$cli" --version
for lock in package-lock.json pnpm-lock.yaml yarn.lock bun.lock; do
  case $lock in
    package-lock.json)
      printf '%s\n' '{"lockfileVersion":3,"packages":{"":{"name":"fixture"},"node_modules/shared":{"version":"1.0.0","dependencies":{"server-only":"0.0.1"}},"node_modules/server-only":{"version":"0.0.1"}}}' > "$fixture/$lock" ;;
    pnpm-lock.yaml)
      printf '%s\n' "lockfileVersion: '9.0'" 'packages:' '  shared@1.0.0: {}' '  server-only@0.0.1: {}' 'snapshots:' '  shared@1.0.0:' '    dependencies:' '      server-only: 0.0.1' '  server-only@0.0.1: {}' > "$fixture/$lock" ;;
    yarn.lock)
      printf '%s\n' '# yarn lockfile v1' '' 'shared@1.0.0:' '  version "1.0.0"' '  dependencies:' '    server-only "0.0.1"' '' 'server-only@0.0.1:' '  version "0.0.1"' > "$fixture/$lock" ;;
    bun.lock)
      printf '%s\n' '{"lockfileVersion":1,"workspaces":{"":{"name":"fixture"}},"packages":{"shared":["shared@1.0.0","",{"dependencies":{"server-only":"0.0.1"}},"sha512-aaa"],"server-only":["server-only@0.0.1","",{},"sha512-aaa"]}}' > "$fixture/$lock" ;;
  esac
  run visible "$lock" "!/$lock" '!/package.json' '!/packages/site/package.json' '!/pnpm-workspace.yaml'
  run ignored-lock "$lock" "/$lock" '!/package.json' '!/packages/site/package.json' '!/pnpm-workspace.yaml'
  if [ "$lock" = package-lock.json ]; then
    run ignored-manifest "$lock" "!/$lock" '!/package.json' '/packages/site/' '!/pnpm-workspace.yaml'
    run ignored-root-manifest "$lock" "!/$lock" '/package.json' '!/packages/site/package.json' '!/pnpm-workspace.yaml'
    run ignored-workspace-config "$lock" "!/$lock" '!/package.json' '!/packages/site/package.json' '/pnpm-workspace.yaml'
  fi
  rm "$fixture/$lock"
done

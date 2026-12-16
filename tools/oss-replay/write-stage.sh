#!/usr/bin/env bash
# Run from the model repo. One app at a time; leave only evidence under _battle.
set -euo pipefail
root=$PWD
app=${1:?peanut, spliit, or morphic}
model=${BATTLE_MODEL_ROOT:-"$root"}
cli=${CODEMOD_CLI:-"$root/_battle/tools/node_modules/.bin/codemod"}
replay=${BATTLE_WRITE_RUN:-write-paths}
out="$root/_battle/logs/$replay/$app"
disk() { df -g /; [ "$(df -g / | awk 'NR==2 {print $4}')" -ge 22 ]; }
disk || exit 22
mkdir -p "$out" "$root/_battle/apps"
work=$(mktemp -d "$root/_battle/apps/$app-write-XXXXXXXX")
isolated=$(mktemp -d "${TMPDIR:-/tmp}/$app-write-XXXXXXXX")
trap 'rm -rf "$work" "$isolated"' EXIT
case "$app" in
  peanut) repo=Brandawg93/PeaNUT; pin=94d732112408 ;;
  spliit) repo=spliit-app/spliit; pin=f293974bb3f0 ;;
  morphic) repo=miurla/morphic; pin=3a25a3b2f24c ;;
  *) exit 2 ;;
esac
export NEXT_TELEMETRY_DISABLED=1
export npm_config_store_dir="$work/pnpm" npm_config_cache="$work/npm" BUN_INSTALL_CACHE_DIR="$work/bun"
export npm_config_package_import_method=hardlink
case "$app" in
  spliit)
    export npm_config_ignore_scripts=true
    # Spliit validates that a DB URL is configured even for its compile.
    # Runtime receives the real disposable cluster from write-paths.mjs.
    unused=$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
    export POSTGRES_PRISMA_URL="postgresql://127.0.0.1:$unused/unavailable"
    export POSTGRES_URL_NON_POOLING="$POSTGRES_PRISMA_URL"
    ;;
  morphic) export FAVICON_PROVIDER_URL=off ;;
esac

guard() { python3 "$root/tools/oss-replay/watch-disk.py" "$@"; }
clone() {
  guard 180 git clone --filter=blob:none --no-checkout "https://github.com/$repo.git" "$1"
  guard 180 git -C "$1" checkout --detach "$pin"
}
probe() {
  guard 400 node "$root/tools/oss-replay/write-paths.mjs" "$app" "$1" "$work/source" "$2" "$out/$1" >"$out/$1.jsonl"
}
clone "$work/source"
git -C "$work/source" rev-parse HEAD >"$out/app-head"
"$cli" --version >"$out/cli"
printf '%s\n' "${BATTLE_MODEL_HEAD:-$(git -C "$model" rev-parse HEAD)}" >"$out/model-head"
if [[ ${BATTLE_USE_NEXT_RESULT:-} != 1 ]]; then
(
  cd "$work/source"
  case "$app" in
    peanut) guard 480 pnpm install --frozen-lockfile ;;
    spliit) guard 480 npm ci --ignore-scripts; guard 180 node_modules/.bin/prisma generate ;;
    morphic) guard 480 bun install --frozen-lockfile ;;
  esac
  rm -rf "$work/pnpm" "$work/npm" "$work/bun"
  guard 720 node node_modules/next/dist/bin/next build
  if [[ ${BATTLE_ASSET_AUDIT:-0} == 1 ]]; then
    node "$root/tools/oss-replay/asset-markers.mjs" "$app" .next/static >"$out/next-assets.json"
  fi
) >"$out/next-build.log" 2>&1
probe next "$work/source"
else
  test -s "$out/next.jsonl"
fi
rm -rf "$work/source/node_modules" "$work/source/.next" "$work/pnpm" "$work/npm" "$work/bun"

clone "$work/start"
guard 600 "$cli" workflow run -w "$model/packages/next-16-to-tanstack-start-1" \
  -t "$work/start" --disable-analytics --param sortImports=false >"$out/start-migrate.log" 2>&1
rm -rf "$work/pnpm" "$work/npm" "$work/bun"
(
  cd "$work/start"
  if [[ $app == spliit ]]; then guard 180 node_modules/.bin/prisma generate; fi
  if [[ ${BATTLE_ASSET_AUDIT:-0} == 1 ]]; then
    guard 720 node "$root/tools/oss-replay/asset-build.mjs" "$out/client-modules.json"
    node "$root/tools/oss-replay/asset-markers.mjs" "$app" .output/public >"$out/start-assets.json"
  else
    guard 720 node node_modules/vite/bin/vite.js build
  fi
) >"$out/start-build.log" 2>&1
probe checkout "$work/start"
disk || exit 22
mv "$work/start/.output" "$isolated/.output"
rm -rf "$work/start"
python3 - "$isolated" <<'PY' >"$out/isolated-links.log"
import os
import sys
from pathlib import Path

root = Path(sys.argv[1]).resolve(strict=True)
for parent in (root, *root.parents):
    assert not os.path.lexists(parent / 'node_modules'), f'ambient dependencies at {parent}'
output = root / '.output'
for link in output.rglob('*'):
    if link.is_symlink():
        resolved = link.resolve()
        print(f'{link.relative_to(output)} -> {os.readlink(link)} (live={link.exists()})')
        assert resolved.is_relative_to(output) or not link.exists(), f'live outward link at {link}'
PY
probe isolated "$isolated/.output"
node "$root/tools/oss-replay/write-matrix.mjs" "$out"
node "$root/tools/oss-replay/hydration-matrix.mjs" "$out"

#!/usr/bin/env bash
# Scan compiled assets; no source edits or client-visible sourcemaps.
set -euo pipefail
root=$PWD
app=${1:?app}
side=${2:?next or start}
out=${3:?absolute evidence dir}
model=${BATTLE_MODEL_ROOT:-"$root"}
cli=${CODEMOD_CLI:-"$root/_battle/tools/node_modules/.bin/codemod"}
mkdir -p "$root/_battle/apps" "$out"
work=$(mktemp -d "$root/_battle/apps/$app-assets-XXXXXXXX")
trap 'rm -rf "$work"' EXIT
guard() { python3 "$root/tools/oss-replay/watch-disk.py" "$@"; }
export NEXT_TELEMETRY_DISABLED=1 npm_config_cache="$work/npm" BUN_INSTALL_CACHE_DIR="$work/bun"
sentinel() { node -e 'console.log("battle-private-"+require("node:crypto").randomBytes(18).toString("hex"))'; }
unused=$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
case "$app" in
  peanut)
    repo=Brandawg93/PeaNUT; pin=94d732112408
    export npm_config_store_dir="$work/pnpm" npm_config_package_import_method=hardlink
    export AUTH_SECRET=$(sentinel) WEB_PASSWORD=$(sentinel)
    export BATTLE_ASSET_VALUE_AUTH_SECRET="$AUTH_SECRET" BATTLE_ASSET_VALUE_WEB_PASSWORD="$WEB_PASSWORD"
    ;;
  spliit)
    repo=spliit-app/spliit; pin=f293974bb3f0
    export npm_config_ignore_scripts=true
    export POSTGRES_PRISMA_URL="postgresql://127.0.0.1:$unused/unavailable?application_name=$(sentinel)"
    export POSTGRES_URL_NON_POOLING="$POSTGRES_PRISMA_URL"
    export OPENAI_API_KEY=$(sentinel)
    export BATTLE_ASSET_VALUE_POSTGRES_PRISMA_URL="$POSTGRES_PRISMA_URL" BATTLE_ASSET_VALUE_OPENAI_API_KEY="$OPENAI_API_KEY"
    ;;
  morphic)
    repo=miurla/morphic; pin=3a25a3b2f24c
    export DATABASE_URL="postgresql://127.0.0.1:$unused/unavailable?application_name=$(sentinel)"
    export FAVICON_PROVIDER_URL=off BETTER_AUTH_SECRET=$(sentinel)
    export BATTLE_ASSET_VALUE_DATABASE_URL="$DATABASE_URL" BATTLE_ASSET_VALUE_BETTER_AUTH_SECRET="$BETTER_AUTH_SECRET"
    ;;
  *) exit 2 ;;
esac
guard 180 git clone --filter=blob:none --no-checkout "https://github.com/$repo.git" "$work/tree"
guard 180 git -C "$work/tree" checkout --detach "$pin"
if [[ $side == start ]]; then
  guard 600 "$cli" workflow run -w "$model/packages/next-16-to-tanstack-start-1" -t "$work/tree" \
    --disable-analytics --param sortImports=false >"$out/migration.log" 2>&1
elif [[ $side == next ]]; then
  (
    cd "$work/tree"
    case "$app" in
      peanut) guard 480 pnpm install --frozen-lockfile ;;
      spliit) guard 480 npm ci --ignore-scripts ;;
      morphic) guard 480 bun install --frozen-lockfile ;;
    esac
  ) >"$out/install.log" 2>&1
else
  exit 2
fi
rm -rf "$work/pnpm" "$work/npm" "$work/bun"
(
  cd "$work/tree"
  if [[ $app == spliit ]]; then guard 180 node_modules/.bin/prisma generate; fi
  if [[ $side == start ]]; then
    guard 720 node "$root/tools/oss-replay/asset-build.mjs" "$out/client-modules.json"
    node "$root/tools/oss-replay/asset-markers.mjs" "$app" .output/public >"$out/markers.json"
  else
    guard 720 node node_modules/next/dist/bin/next build
    node "$root/tools/oss-replay/asset-markers.mjs" "$app" .next/static >"$out/markers.json"
  fi
) >"$out/build.log" 2>&1
if [[ ${BATTLE_ASSET_PROBE:-} == 1 ]]; then
  stage=$side
  if [[ $side == start ]]; then stage=checkout; fi
  BATTLE_WRITE_FLOWS=${BATTLE_WRITE_FLOWS:-login} guard 180 node "$root/tools/oss-replay/write-paths.mjs" \
    "$app" "$stage" "$work/tree" "$work/tree" "$out/browser" >"$out/browser.jsonl"
fi

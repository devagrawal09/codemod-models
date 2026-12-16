#!/bin/bash
set -e
ROOT=$PWD
app=$1
name="$app-next-standalone"
work="$ROOT/_battle/apps/$name"
log="$ROOT/_battle/logs/$name"
disk() { df -g /; test "$(df -g / | awk 'NR==2 {print $4}')" -ge 22; }
export CI=true NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 HUSKY=0
case "$app" in
  workout-cool)
    source _battle/workout-env.sh
    pin=960055dc09a2; site="$work"; urls="$ROOT/_battle/standalone-workout.urls"
    export npm_config_store_dir="$ROOT/_battle/${NEXT_STANDALONE_STORE_PREFIX:-standalone}-workout-store"
    ;;
  nodejs-org)
    pin=41d716f0c7d9; site="$work/apps/site"; urls="$ROOT/_battle/node.urls"
    export NEXT_PUBLIC_STATIC_EXPORT=false NEXT_PUBLIC_BASE_PATH=/nodejs-website
    export PNPM_CONFIG_STORE_DIR="$ROOT/_battle/${NEXT_STANDALONE_STORE_PREFIX:-standalone}-node-store"
    ;;
  *) exit 2;;
esac
disk
git clone -q "$ROOT/_battle/apps/$app-next" "$work"
trap 'cd "$ROOT"; rm -rf "$work"; df -g /' EXIT
git -C "$work" -c advice.detachedHead=false checkout -q --detach "$pin"
cd "$work"
disk
if [ "$app" = workout-cool ]; then
  if [ "${WRITE_PATHS_APP:-}" = "$app" ]; then
    perl -0pi -e 's/const nextConfig: NextConfig = \{/const nextConfig: NextConfig = {\n  turbopack: { root: process.cwd() },/' next.config.ts
  else
    perl -0pi -e 's/const nextConfig: NextConfig = \{/const nextConfig: NextConfig = {\n  output: "standalone",\n  outputFileTracingRoot: process.cwd(),\n  turbopack: { root: process.cwd() },/' next.config.ts
  fi
  p="$ROOT/_battle/pnpm9/node_modules/.bin/pnpm"
  "$p" install --ignore-workspace --no-frozen-lockfile --ignore-scripts > "$log-install.log" 2>&1
  "$p" prisma generate > "$log-prisma.log" 2>&1
  if [ "${WRITE_PATHS_APP:-}" = "$app" ]; then
    "$p" exec tsx scripts/import-exercises-with-attributes.ts ./data/sample-exercises.csv > "$log-write-seed.log" 2>&1
  fi
else
  if [ "${WRITE_PATHS_APP:-}" != "$app" ]; then
    perl -0pi -e 's/withNextIntl\(\{ \.\.\.nextConfig, \.\.\.platformConfig \}\)/withNextIntl({ ...nextConfig, ...platformConfig, output: "standalone" })/' apps/site/next.config.mjs
  fi
  p=pnpm
  "$p" install --frozen-lockfile --ignore-scripts > "$log-install.log" 2>&1
  disk
  "$p" --filter @node-core/rehype-shiki --filter @node-core/ui-components build > "$log-workspace-build.log" 2>&1
  cd "$site"
  "$p" build:blog-data > "$log-blog-data.log" 2>&1
fi
git diff -- '*next.config.*' > "$log-config.diff"
disk
"$p" build > "$log-build.log" 2>&1
disk
cd "$ROOT"
if [ "${WRITE_PATHS_APP:-}" = "$app" ]; then
  (
    cd "$site"
    PROBE_REQUIRE_NEXT_LOOPBACK=1 python3 "$ROOT/_battle/probe.py" "$log-checkout.jsonl" "$urls" \
      "$p" exec next start --hostname 127.0.0.1 --port @PORT@
  )
  exit
fi
if [ "$app" = nodejs-org ]; then
  python3 - "$site" "$log" <<'PY'
import collections, gzip, json, os, pathlib, sys
site, log = pathlib.Path(sys.argv[1]), sys.argv[2]
seen = collections.defaultdict(set)
with gzip.open(log + "-trace-files.jsonl.gz", "wt") as out:
    for trace in sorted((site / ".next").rglob("*.nft.json")):
        if "standalone" in trace.relative_to(site).parts:
            continue
        files = json.loads(trace.read_text()).get("files", [])
        if files:
            out.write(json.dumps({"manifest": str(trace.relative_to(site)), "files": files}) + "\n")
        for path in files:
            source = os.path.relpath(os.path.normpath(trace.parent / path), site)
            for name, matches in [
                ("pages", source.startswith("pages/")),
                ("snippets", source.startswith("snippets/")),
                ("locales", "/locales/" in source and "website-i18n" in source),
                ("typescript declarations", "/typescript/lib/" in source and source.endswith(".d.ts")),
            ]:
                if matches:
                    seen[name].add(source)
                    seen[name + " manifests"].add(str(trace.relative_to(site)))
with open(log + "-trace-summary.json", "w") as out:
    json.dump({key: (sorted(values) if key.endswith("manifests") else len(values)) for key, values in seen.items()}, out, indent=2)
PY
  find "$site/.next/standalone" -type f | sed "s|^$site/.next/standalone/||" | sort > "$log-full-inventory.txt"
fi
python3 _battle/next-standalone.py "$work" "$site/.next/standalone" "$urls" "$log"

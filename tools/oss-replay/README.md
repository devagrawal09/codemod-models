# OSS replay: write paths

Run from the model repo root on the Mac, one app at a time. The write stage
builds fresh pinned Next first, then migrates another fresh clone and runs
Start twice: inside the checkout and with only the isolated `.output`.
No app source patches, cloud credentials, Docker, or live services are needed.

```sh
npm install
npm install --prefix _battle/write-tools --no-save \
  playwright@1.66.0 embedded-postgres@18.3.0-beta.17 bcryptjs@3.0.3
# Only if npm skipped the embedded PG package's postinstall on Apple Silicon:
(cd _battle/write-tools/node_modules/@embedded-postgres/darwin-arm64 &&
  node scripts/hydrate-symlinks.js)
_battle/write-tools/node_modules/.bin/playwright install chromium --only-shell

export CODEMOD_CLI="$PWD/_battle/tools/node_modules/.bin/codemod"
for app in peanut spliit morphic; do
  npm run replay:write -- "$app"
done
```

The app pins and evidence are in `app-head` and `model-head` under
`_battle/logs/write-paths/<app>`. Change the output label with
`BATTLE_WRITE_RUN`. Point `BATTLE_MODEL_ROOT` at an installed model snapshot
and pass its `BATTLE_MODEL_HEAD` when testing a particular commit rather than
the current branch. For example, export `1804abda` into a fresh directory and
run `npm install` there before pointing the runner at it. Do not overwrite a
baseline if comparing a candidate fix. The replay checks disk space before
clone/install/build and stops owned work below 22 GiB.

Spliit uses `npm ci --ignore-scripts` and standalone `prisma generate`.
The browser stage provisions a disposable native PostgreSQL cluster bound
to loopback and runs the pinned repository's SQL into it; it never invokes
`prisma migrate deploy`. Morphic uses its real local Better Auth mode, not
Supabase, SMTP or a mocked session. Fixtures seed records only where
necessary to test an edit, delete or share independently of a previous flow;
each accepted write is checked independently with a DB read, persisted
configuration or a follow-up GET.

Chromium installs a request allowlist before its first navigation, blocks
service workers and disallows other HTTP and WS origins. JavaScript-off form
checks are separate browser profiles, not a simulated `noscript` user agent.
Settings implemented as buttons (no HTML form) are only tested with JS on.
_Fails_ means the requested effect did not complete, not automatically a
migration regression. For example, an original Next form built around
`onSubmit` cannot run without JS either. External-service flows are
_not run_, never reported as passes.

`next.jsonl`, `checkout.jsonl`, and `isolated.jsonl` have the page state,
browser errors, request methods/statuses and persistence result. Per-server
logs include app diagnostics. `write-matrix.mjs` prints the matrix and counts
rows as same/different/broken like the URL probes; set
`BATTLE_REQUIRE_PARITY=1` to fail on differing outcomes. Matching failures
are **not** proof of a working feature. Read the detailed evidence for each
failure and use [the inventory](./INVENTORY.md) to distinguish native forms,
hydrated forms, plain actions and tRPC/HTTP operations.

To compare hydration for the pages actually visited, run
`node tools/oss-replay/hydration-matrix.mjs _battle/logs/write-paths/<app>`.
Uncaught exceptions and detected error boundaries are distinct from caught
console errors (e.g. the deliberately blocked service worker registration).

## Public asset audit

Set `BATTLE_ASSET_AUDIT=1` to collect asset inventories during the write
stage without a second build. This neither changes the app's files nor sets
credential canaries.

`asset-stage.sh <app> next|start <absolute evidence dir>` builds the same
pin in an independent scratch directory. On Start it records the client
output module graph and rendered lengths, without enabling source maps or
editing app code. On both sides it scans the public assets for distinctive
server strings and unique disposable private env canaries, printing only
marker names and output file paths. A client reference can contribute a
module ID without exposing the original action body; compare module IDs and
markers before concluding that an implementation leaked. Never pass real
keys or add private values to the evidence.

To classify the client graph, run `asset-source.mjs <pristine app checkout>`
to produce pinned-source JSON, then `asset-summary.mjs <source JSON>
<client-modules.json>` to cross-match action modules and Node/DB-only
dependencies. `BATTLE_ASSET_PROBE=1 BATTLE_WRITE_FLOWS=login` also opens
PeaNUT's login page against the audited build using the same browser rules.

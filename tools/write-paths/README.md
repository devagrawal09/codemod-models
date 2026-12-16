# Real-app write replay (macOS)

Use local clones of `Snouzy/workout-cool` at `_battle/apps/workout-cool-next` and
`nodejs/nodejs.org` at `_battle/apps/nodejs-org-next`. The replay creates separate
disposable checkouts of the exact pinned commits. Set `CODEMOD_CLI` to the absolute
path of the CLI 2.3.0 executable (default `_battle/tools/codemod-2.3.0/codemod`).
Use pnpm on `PATH` and install pnpm 9 in `_battle/pnpm9` for the pinned workout
Next install. Run from the migration repo root at the model revision under test.
Keep at least 22 GiB free before clone/install/build; don't run both app builds
concurrently.
Install the browser and DB tooling into the ignored workspace:

```sh
npm install
npm install --prefix _battle/pnpm9 --no-audit --no-fund pnpm@9.15.9
npm install --prefix _battle/write-tools --no-audit --no-fund \
  embedded-postgres@19.0.0-beta.20 playwright@1.61.1
export PLAYWRIGHT_BROWSERS_PATH="$PWD/_battle/write-tools/browsers"
_battle/write-tools/node_modules/.bin/playwright install chromium --only-shell
node tools/write-paths/replay.mjs workout-cool
node tools/write-paths/replay.mjs nodejs-org
node tools/write-paths/results.mjs workout-cool
node tools/write-paths/results.mjs nodejs-org
```

The write stage extends the existing URL replays: Next **first** in its original
checkout, then Start in the checkout, from only `.output` at the original build
path, and from relocated `.output`. nodejs.org additionally retains the existing
workspace-CWD case. A fresh loopback-only PostgreSQL cluster, pinned app SQL
migrations and the app's exercise importer supply workout-cool's local data. The
working Next signup account is reused for independent sign-in controls; each signup
attempt otherwise uses a distinct address. A Start signup failure therefore
doesn't itself mask an unrelated Start sign-in failure. Do not point this at an
existing DB. No provider requests are necessary for the local credentials tests
(email verification is disabled at this pin); browser non-loopback traffic is blocked
before navigation, and provider-dependent flows aren't submitted.

Each `*.write.jsonl` row records the UI outcome, persistence check, requests and
statuses, console errors, and any blocked browser hostnames. Request/response bodies,
authorization headers, cookies and URL queries are not printed. The JS-disabled
tests submit the same forms with scripts off; a native GET reload without a write
is **not** a pass. The generated password belongs to the disposable DB only.
The signup/signin test values and DB connection URL are never committed.
The two mobile API probes are explicitly labelled: they use a browser acquired
session but do not claim those APIs are called by the website's UI.

The JSONL reporter deliberately doesn't require all tests to succeed on Next:
gates should compare real baseline behavior, including client-only forms that
can't work with JS disabled on either framework. Missing artifacts/fixtures are
reported as missing or not run, never as successes.

# dev/next-start-approved-0915 at 48dbab8f

This adds a merge of `dev/next-start-battle-oss-2` at `0647fe32` on top of `e75a41ee`. That range contains `55410270`, which was already merged here. The earlier steps and conflicts are listed in `approved-0915-report.md`.

## Conflicts in the 0647fe32 merge (every resolution keeps both sides' behavior)
- **`workflow.ts`, the `src/server.ts` template:** the redirect work builds its Start handler with `createStartHandler(streamWithNavigation)`. This range adds the `./start/proxy-pipeline` module and the public-file continuation. Both are kept. The continuation goes through the same handler: `if (isPublicContinuation(request)) return fetch(request, opts)`.
- **`tests/stand-in-inventory.ts`, `next/request.ts`:** the union of both export lists. The static side's list lacked only `refusalDetail`.
- **`tests/built-apps.test.ts`, imports:** both `rawRequest` and `setRuntimeFiles`.
- **`README.md`:**
  - the shared "Path-based protection" item keeps its case/escape hole, since the path-spelling fix isn't on this branch;
  - its public-file sentence is replaced by a "Fixed" pointer;
  - this range's "Static files with a proxy" item is added.
- **`stand-ins.generated.ts`:** re-embedded from the merged stand-ins.

## Formatting audit of the range
- **Text matching:** none of its code finds emitted code or config by its text. The only replaces are on URLs and paths.
- **Build-time fills:** its stand-ins have no placeholders or load hooks, so nothing needs to join the paired-file checks.
- **Inventory:** the stand-in inventory already lists its three new stand-ins.

## Results on 48dbab8f
- **Typecheck:** tsc clean.
- **Unit:** 338 pass, 0 fail.
- **Boundary tests:** 16 of 16 on CLI 2.2.1. 2.3.0 isn't available to me.
- **Built suite:** 12 tests, unformatted and under the alternate formatter: 11 pass, 0 fail, 1 todo (FormData) in each. That includes this range's "public assets use the Next proxy before static serving, including standalone output", the page-check live test with `/vault` as a real row, and the layout-only test.
- **Isolation canary:** passes.
- **streaming-parity:** passes.
- **spliit:** builds, with the map stamped into the server bundle.
- **morphic:** sign-up and feedback write their rows; 0 refusals; 0 page errors.

## Failing, and failing on 0647fe32 by itself (not caused by the merge)
- **What fails:** `stand-in-runtime.mjs` (plain and `--browser`), and therefore `npm run test:built`, which runs it after streaming-parity.
- **The error:** `Cannot find module …/src/start/static-proxy-path`.
- **Why:** the audit `auditNodeTools` imports every `config` and `nitro` stand-in in plain Node. `static-proxy-dev.ts` (`config`) and `static-proxy.ts` (`nitro`) import `./static-proxy-path` with no extension, and plain Node can't resolve that. They're the first `config`/`nitro` stand-ins that import a sibling as a value; the other such import, in `server-function-pages-runtime.ts`, is `import type` and gets erased.
- **Real apps are fine:** Vite bundles the config's local imports, and Nitro bundles its plugins, so a real app resolves it.
- **The same failure on plain 0647fe32:** I reproduced it in a clean worktree at that commit (`node tests/tools/stand-in-runtime.mjs`, exit 1 with the same error).
- **Not fixed here:** it's the static range author's code.
- **Fix options for its author:**
  - have the audit resolve extensionless relative imports the way Vite and Nitro do (a resolve hook in that one `node -e` run);
  - or give each of the two stand-ins its own copy of `devPublicPath`.

  Moving the helper into one of the two files doesn't work: the other would still import a sibling.

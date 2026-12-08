# @codemod/fs-to-async

Turns sync `node:fs` calls into `await fs.promises.*`, makes the functions
around them `async`, and walks up their callers as far as it can prove the
`await` is safe. Every call it leaves sync is in the report, with a reason.
A codemod 2.2 workflow (`codemod >=2.2.0-0`). TypeScript and JavaScript.

```sh
codemod run .                                  # in this directory, against a project
codemod run . --param 'exclude=["test/"]'      # path prefixes to skip, besides node_modules/
```

The run's output (the workflow's return value) is the report. Nothing is
written into the target besides the rewrite itself.

## What it changes

```ts
// before
import { readFileSync } from "node:fs";
export function readConfig(path: string) {
  return JSON.parse(readFileSync(path, "utf8"));
}
// load.ts
export function loadConfig(dir: string) {
  const config = readConfig(`${dir}/app.json`);
  return config.name;
}
// main.ts (ESM)
const name = loadConfig(process.cwd());

// after
import { readFile } from "node:fs/promises";
export async function readConfig(path: string) {
  return JSON.parse(await readFile(path, "utf8"));
}
export async function loadConfig(dir: string) {
  const config = await readConfig(`${dir}/app.json`);
  return config.name;
}
const name = await loadConfig(process.cwd());
```

- Matches `fs` and `node:fs` only: `import fs`, `import * as fs`, named
  imports (with `as`), `const fs = require("fs")`, destructured `require`,
  and `require("fs").xSync(...)`. Not `fs-extra`, not `graceful-fs`, not the
  callback API.
- 27 calls convert (`readFileSync` → `readFile`, same arguments): see
  `src/table.ts`. A namespace import writes `fs.promises.x`; a named import
  gets `x` from `node:fs/promises` (or `fs/promises`, as the file spells it),
  and the sync import goes once nothing uses it. A destructured `require`
  writes `require("fs").promises.x` and keeps its now-unused binding.
- The `await` goes on the call, so values stay values:
  `(await fs.promises.stat(p)).isFile()`, `cache.set(id, await readUser(id))`.
- A declared return type `T` becomes `Promise<T>` (`(): void` →
  `(): Promise<void>`); one that is already a `Promise` stays. Names stay:
  a helper called `copyDirSync` is async after the run.
- ESM top level gets top-level `await`. Already-async functions only get the
  `await`.
- All of a language's edits are one commit: a callee made async and its
  awaiting caller land together or not at all.

## What it leaves, and why

Each report line is `{ file, line, call, reason, action, detail }`;
`action: "converted"` marks a note on code that did change.

| reason | |
| --- | --- |
| `no-twin` | `existsSync`, `realpathSync.native`, `globSync`, `opendirSync`, `mkdtempDisposableSync`, any other `*Sync` |
| `fd-handle` | `openSync`, `mkstempSync` and the fd calls: the promise API gives a `FileHandle` |
| `computed-method` | `fs[name](...)`, `Reflect.apply(fs.readFileSync, ...)`, a sync method passed as a value |
| `callback` / `constructor` / `jsx` | a function on the way up is called as a callback (`forEach`, `.catch`, `setTimeout`), with `new`, or as JSX |
| `constructor` / `getter` / `setter` / `generator` | the function itself can't be `async` |
| `class-field` / `param-default` / `decorator` | `await` isn't allowed at that spot |
| `cant-edit-modifiers` | a method with decorators or `static` / `public` / `override`: no helper places `async` after them |
| `public-export` | an export of a library's public API (`publicSpecifiers`, and the package has `exports` or isn't `private`) |
| `no-callers` | an export, a method or a property value (a hook, a provider's method) with no callers in the repo: something outside the graph calls it and would not await it, so it's left. A plain local function (a declaration, or bound to a `const`/`let`) with none is converted, with a note |
| `return-type` | the function returns a type predicate (`x is T`) or `asserts x`, or is bound to a typed variable (`const f: Reader = …`) whose type would need a `Promise` |
| `unresolved-call` | the function is used as a value somewhere (`Error.captureStackTrace(err, fn)`, `{ load: fn }`), so its calls can't be proven |
| `cjs-top-level` | CommonJS top level can't `await` |
| `other-language` | a file of another language imports the function; that language's call graph is separate |
| `left-on-purpose` | `void readFileSync(p)` |
| `would-float` | a promise that would end up unawaited (a guard; the walk should not produce one) |
| `edit-failed` | the commit failed; nothing was written for that language |

Blocked flows down: when any caller can't become async, the function stays
sync, and so does everything that only exists to serve it. One clean caller
does not save a function that also has a bad one.

## Real runs (dry run, `exclude: test/`)

Counts before the run are `rg` hits for sync `node:fs` calls outside tests.

| repo @ commit | sync calls before | found | converted | made async | reported by reason |
| --- | --- | --- | --- | --- | --- |
| unjs/jiti @ `fd3bb28` (v2.7.0) | 12 | 12 | 0 | 0 | callback 8, no-twin 3, unresolved-call 1 |
| cosmiconfig/cosmiconfig @ `0448bbc` | 3 | 3 | 0 | 0 | unresolved-call 2, generator 1 |
| privatenumber/get-tsconfig @ `bb478c0` | 4 (via `cacheFs`) + 1 bench | 2 | 0 | 0 | computed-method 1, callback 1 |

jiti's sync `require` API stops every walk, as expected: `cache.ts`,
`utils.ts` and `eval.ts` reach `evalModule` and `nativeImportOrRequire`
through `.catch((error) => …)` callbacks, `utils.ts:15` through a `resolve`
function passed to `Object.assign`, and `require.ts:148` through
`jitiRequire`, which `Error.captureStackTrace(err, jitiRequire)` uses as a
value. cosmiconfig's sync explorer passes `load`/`search` as values to its
cache helper, and `#getDirs` is a generator. get-tsconfig reaches fs through
`fs[name]`. No run changed a file, so the repos' own tests were not re-run.

### Runs that convert (exclude `test/`, `tests/`, `types-test/`)

CLIs and build tools, where sync fs sits in internal helpers under async
code. Counts are from the workflow's report.

| repo @ commit | found | converted | made async | sites awaited | reported by reason | the repo's own checks after the diff |
| --- | --- | --- | --- | --- | --- | --- |
| egoist/tsup @ `198479b` | 12 | 7 | 6 | 18 | no-twin 4, callback 1 | `tsc --noEmit` clean; `pnpm test` 91/91 |
| antfu-collective/ni @ `d27dccd` | 31 | 13 | 5 | 18 | no-twin 15, callback 3 | same as unchanged HEAD: 1 tsc error (`handler.ts:132`) and 4 catalog tests fail before and after; 728 pass |
| unjs/mkdist @ `9599dac` | 1 | 1 | 1 | 5 | none | not run |
| release-it/release-it @ `afa36e0` | 7 | 2 | 2 | 7 | callback 2, fd-handle 1, constructor 1, cant-edit-modifiers 1 | not run |
| unjs/unbuild @ `cf1c303` | 4 | 0 | 0 | 0 | no-twin 2, no-callers 2 | (nothing changed) |

The first pass at these runs found two bugs, both fixed with fixture 10:
functions made async kept their return annotation (`async function
copyDirSync(...): void`, which doesn't compile), and unbuild's
`"build:prepare"` hook, a method in a preset object with no resolved callers,
was made async as if it were a local function; hookable calls it, and
nothing proves the call is awaited. It is now `no-callers`, and so is
`listRecursively` under it.

tsup, sample (`src/fs.ts`, `src/lib/public-dir.ts`; `copyPublicDir` is then
awaited in its two callers in `src/index.ts`, both already in async functions):

```diff
-export function copyDirSync(srcDir: string, destDir: string): void {
+export async function copyDirSync(srcDir: string, destDir: string): Promise<void> {
   if (!fs.existsSync(srcDir)) return
-  fs.mkdirSync(destDir, { recursive: true })
-  for (const file of fs.readdirSync(srcDir)) {
+  await fs.promises.mkdir(destDir, { recursive: true })
+  for (const file of await fs.promises.readdir(srcDir)) {
     ...
-    const stat = fs.statSync(srcFile)
+    const stat = await fs.promises.stat(srcFile)
     if (stat.isDirectory()) {
-      copyDirSync(srcFile, destFile)
+      await copyDirSync(srcFile, destFile)
     } else {
-      fs.copyFileSync(srcFile, destFile)
+      await fs.promises.copyFile(srcFile, destFile)
     }

-export const copyPublicDir = (
+export const copyPublicDir = async (
   publicDir: string | boolean | undefined,
   outDir: string,
 ) => {
   if (!publicDir) return
-  copyDirSync(path.resolve(publicDir === true ? 'public' : publicDir), outDir)
+  await copyDirSync(path.resolve(publicDir === true ? 'public' : publicDir), outDir)
 }
```

ni turns its `.npmrc` / `.yarnrc.yml` / `nirc` readers and the bun, pnpm and
yarn catalog providers' `fs.readFileSync` / `writeFileSync` into
`fs.promises`, with `getRangePrefix` made async and awaited in the catalog
handler. Its `package-json.ts` stays sync: a test calls it from a callback.

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs fixtures 1-10 in
`tests/fixtures/` through the engine/2.1 CLI: `input/` is the target,
`expected/` the tree after the run, `report.json` the counts and report lines.
`CODEMOD_UPDATE_FIXTURES=1` rewrites them.

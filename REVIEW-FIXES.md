# Duet review fixes

Tracks all 82 findings from `REVIEW-models.md` (Dec 12). “Fixed” can mean a safe automatic edit or an explicit manual-review stop that preserves the incompatible code. The downloaded review describes the failing cases but did not include the separate `tests/review.test.ts` files; regression tests reproduce the described inputs.

## Branches

- `dev/review-models-fixes` starts at `origin/dev/dot-model-first`. It imports the Round 8 models (`d794c18c` → `b205a2b9`) and the original cache refactor (`b83babba` → `bfb09327`).
- Next.js (`bdf26735`) and React Router 5 (`ba12f8e7`, `0a82d7c3`) fix packages from `dev/dot-model-first`. Mongoose and Tailwind fixes (`8bda7072`, `a2cc2da4`, `3a3717a4`) apply to the imported Round 8 packages; the source commits on the Round 8 base are `e4a193a6`, `fc1d1e9a`, and `d036d449`.
- Jest/Vitest fixes are `a3b0145b`, `9edcf63f`, `e4d8f673`, and `ce726e35`. The integration removes AST caches introduced after the cache branch and also hardens the checker (`70d47bbe`).
- The route-cache fix is independent: `6c3f3d32` on `dev/model-cache-keys`, cherry-picked as `19d5606b` here. Other review fixes belong on `dev/review-models-fixes`.
- The same 80-route link loop on codemod 2.2.1 took 14,411 → 98 ms (React Router 6), 13,732 → 88 ms (React Router 7), and 12,679 → 104 ms (Remix 2) on this machine. The regression spec uses a 1,000 ms budget and checks that all 80 links still resolve.

## Verification

- Used the npm release of codemod **2.2.1**. The changed workspaces were checked with `npm test -w <workspace>` and `npm run typecheck -w <workspace>`. All new high regressions passed. React Router, Remix, Jest, Vitest, Mongoose, Tailwind and the report suites passed (one existing Mongoose skip). The node-cache checker and its tests passed.
- Both Next migration suites passed. Next 15 and 16 passed typecheck but still have the same two and four existing route-move test failures documented by Duet on the reviewed branches. Root-wide testing also covers unrelated packages with baseline failures; it is not a clean pass.

## React Router and Next.js

| ID | Finding | Disposition |
| --- | --- | --- |
| A-H1 | react-router/5-to-6: descendant `<Routes>` keep their absolute v5 paths under a `/*` parent route | Fixed — leave known or potentially nested Switch trees for manual migration instead of emitting broken absolute descendant routes. |
| A-H2 | react-router/5-to-6 workflow: a second run bumps react-router-dom to 6 while TODO files still hold v5 code | Fixed — existing unresolved TODOs still block the dependency bump on reruns. |
| A-H3 | next-15 and next-16 `awaitRequestApis` (commit efbe634): the ASI guard misses a previous statement that is an `if`/`for`/`while` whose body has no semicolon | Fixed — guard the new leading `(` after unbraced control flow in both Next models; also test braced and unbraced bodies. |
| A-H4 | next/14-to-15: an exported synchronous helper in `lib/` is made async, and its callers aren't changed | Fixed — only convert known Next.js entry functions to async; flag synchronous exported helpers without editing their callers' contract. |
| A-H5 | next/14-to-15: a props read inside a nested synchronous callback gets `await` inside that callback (SyntaxError) | Fixed — check the actual enclosing function; report a synchronous callback unless the read is already unwrapped in the route. |
| A-M1 | react-router/5-to-6: `NavLink activeClassName` / `activeStyle` survive the bump | Fixed — report legacy NavLink activeClassName / activeStyle. |
| A-M2 | react-router/5-to-6: `NavLink exact` isn't renamed to `end` | Fixed — report NavLink exact instead of silently carrying it into v6. |
| A-M3 | react-router/5-to-6: `<Link to={{ pathname, state }}>` keeps `state` inside `to` | Fixed — report Link to objects with embedded state. |
| A-M4 | react-router/5-to-6: relative `<Link to>` values change meaning and aren't flagged | Fixed — report relative destinations with changed matching semantics. |
| A-M5 | react-router/5-to-6: a namespace import is only flagged when the file text names Switch/useHistory/Redirect/withRouter/useRouteMatch/Prompt/RouteComponentProps | Fixed — report router namespace imports conservatively. |
| A-M6 | react-router/5-to-6: `StaticRouter` stays imported from `react-router-dom` and the app is bumped | Fixed — report the changed StaticRouter import. |
| A-M7 | react-router/5-to-6: `matchPath(pathname, { path, exact })` keeps the v5 argument order after the bump | Fixed — report legacy matchPath calls before bumping. |
| A-M8 | react-router/5-to-6: `<Router history={createBrowserHistory()}>` isn't flagged | Fixed — report custom Router history props. |
| A-M9 | react-router/5-dead-routes: a route reached through the `history` route prop is reported dead, and `remove=true` deletes it | Fixed for direct history route-prop callers — preserve routes when those calls are seen. |
| A-M10 | next/14-to-15: `params` passed to a child component is typed `Promise` and handed on with no TODO | Fixed — report passed-through async props when they cannot safely be unwrapped. |
| A-M11 | next/14-to-15: a page typed with an imported props type keeps a sync `params` type, with no TODO | Fixed — report unresolved imported props types for known route-prop uses. |
| A-M12 | next/14-to-15: `params` in `opengraph-image`, `twitter-image`, `icon` and `apple-icon` isn't covered | Fixed — handle async props in generated App Router metadata images. |
| A-M13 | next/14-to-15: `export const runtime = "experimental-edge"` (an error on 15) is neither rewritten nor listed | Fixed — rewrite the old App Router runtime literal to `edge`. |
| A-L1 | next/14 knows 15 conventions. | Deferred |
| A-L2 | react-router/5 docstring copied from the 6 model. | Fixed — docstring now says the model checks for v5. |
| A-L3 | 14-to-15 README "Not covered" list is incomplete. | Deferred in part — the `experimental-edge` change is implemented and documented; the other omissions remain. |

## Jest and Vitest

| ID | Finding | Disposition |
| --- | --- | --- |
| B-H1 | `jest --watchAll=false` becomes `vitest=false`, which runs nothing and exits 0 | Fixed — `--watchAll=false` becomes `vitest run`. |
| B-H2 | Jest-only CLI flags are kept, and `vitest run` rejects them | Fixed — translate supported flags, drop Jest-only control flags, and block unsupported regex arguments. |
| B-H3 | A project on Jest's default config gets no Vitest config, but loses Jest | Fixed — create a default Vitest config with globals enabled. |
| B-H4 | Tests under `__tests__/` without `.test`/`.spec` in their names stop running | Fixed — retain Jest's default test globs including plain files under `__tests__/`. |
| B-H5 | The `setupFilesAfterEnv` file (and any test helper outside test paths) keeps calling `jest` | Fixed — migrate uses of Jest globals in setup files and helpers outside test paths. |
| B-H6 | `restoreAllMocks` / `restoreMocks: true` now reset every `vi.fn` | Fixed — flag `restoreAllMocks` and `restoreMocks: true`. |
| B-H7 | A mock's own `.mockReset()` (and `.mockRestore()`) changes meaning | Fixed — flag mock reset/restore methods with changed semantics. |
| B-H8 | `done`-callback tests are migrated | Fixed — flag done callbacks in tests and hooks, including callbacks that don't reference `jest`. |
| B-H9 | A `jest` (or `it`, `vi`…) imported from a local module is taken as the framework's global | Fixed — local imports no longer fall back to Jest or Vitest globals. |
| B-H10 | Snapshots of mock functions no longer match | Fixed — report inline and external snapshots with the unnamed mock format. |
| B-H11 | Fake timers no longer fake `process.nextTick` / `queueMicrotask` | Fixed — flag fake timers combined with `nextTick` or `queueMicrotask`. |
| B-H12 | A `jest --coverage` script loses its coverage provider | Fixed — add the version-matched coverage provider when coverage is enabled. |
| B-H13 | Scripts that run jest behind a prefix aren't rewritten, but Jest is removed | Fixed — handle simple prefixes and block unsupported script invocations. |
| B-H14 | Root `__mocks__` automocks of node modules stop applying | Fixed — report root automatic mocks before changing files or dependencies. |
| B-M1 | `jest.useFakeTimers()` under the config's `legacyFakeTimers` becomes modern | Fixed — flag legacy fake timers selected by the Jest config. |
| B-M2 | `testTimeout` no longer covers hooks | Fixed — carry Jest's timeout into Vitest's hook timeout. |
| B-M3 | The order of `afterEach`/`afterAll` hooks flips | Fixed — preserve Jest's hook order. |
| B-M4 | A module-mock factory that omits exports other modules import | Fixed — flag literal factories missing a named export used elsewhere. |
| B-M5 | A `jest` re-exported through a helper module is missed | Fixed — report Jest re-exports for review. |
| B-M6 | Focused-tests report: `require("@jest/globals")` and namespace imports are missed | Fixed — the report identifies CommonJS and namespace bindings as unread rather than silently ignoring these files. |
| B-M7 | Snapshot-only report misreads tests that use the test context's `expect`, or `assert` | Fixed — count the test context's `expect` and Vitest `assert`. |
| B-L1 | `unfocus` of an imported `fit` writes `it` without importing it | Deferred |
| B-L2 | tsconfig `types: ["jest"]` is left after `@types/jest` is removed | Deferred |
| B-L3 | Smaller notes, no tests | Deferred |

## Mongoose and Tailwind

| ID | Finding | Disposition |
| --- | --- | --- |
| R-H1 | mongoose/6-to-8: a `create()` callback with spread documents is rewritten so it receives an array | Fixed — keep variadic `create()` callbacks for manual migration so the scalar callback value does not become an array. |
| R-H2 | tailwind/3-to-4: classes in `@layer components` that are `@apply`'d break the v4 build, with no TODO | Fixed — detect `@apply` targeting classes from old component/utility layers across stylesheets and block the upgrade with a diagnostic. |
| R-H3 | tailwind/3-to-4: overriding a default `fontSize` key adds a line-height that v3 didn't set | Fixed — reset v4's default companion line-height when migrating a scalar v3 default-size override. |
| R-M1 | mongoose/6 and mongoose/8: `var` and `let` requires of mongoose are not bindings | Fixed — detect `var` and `let` requires. |
| R-M2 | mongoose/6 and mongoose/8: `const { Schema, model } = mongoose` is not recognized | Fixed — recognize members destructured from mongoose. |
| R-M3 | mongoose/6-to-8: `remove()` on models the model can't see is silently skipped | Deferred for CommonJS/default-export model receivers; newly recognized bindings no longer slip through. |
| R-M4 | mongoose/6-to-8: `doc.remove()` on a document loaded by a query gets no TODO | Deferred — needs reliable document receiver attribution across queries. |
| R-M5 | mongoose/6-to-8: `mongoose.Types.ObjectId(x)` without `new` is not flagged | Deferred — no ObjectId constructor rewrite or diagnostic in this pass. |
| R-M6 | mongoose/6-to-8: `remove` middleware registered with an event array is not flagged | Fixed — flag `remove` middleware in an event array. |
| R-M7 | mongoose/6-to-8: a used result of `doc.deleteOne()` is not flagged | Fixed — flag consumed document delete results. |
| R-M8 | mongoose/6-to-8: no version detection, so a v8 project gets TODOs (and, with the param, changed behavior) | Fixed — skip packages already declared on Mongoose 8+. |
| R-M9 | tailwind/3-to-4: side-specific `-sm` radii are not renamed and get no TODO | Fixed — migrate side-specific small radii. |
| R-M10 | tailwind/3-to-4: `bg-[--brand]` is left as is, which emits invalid CSS in v4 | Fixed — translate arbitrary CSS variable shorthand. |
| R-M11 | tailwind/3-to-4: stacked-variant order changes are flagged only on renamed utilities | Fixed — flag order-sensitive stacked variants even if the base utility is not renamed. |
| R-M12 | tailwind/3-to-4: class strings outside JSX attributes (cva, clsx, cn constants) are neither renamed nor flagged | Deferred — needs context-sensitive class-string analysis. |
| R-M13 | tailwind/3-to-4: `.vue`, `.svelte`, `.astro` and `.mdx` templates are not scanned at all | Deferred — needs template-specific extraction for other extensions. |
| R-M14 | tailwind-4 model: `--font-weight-*` is read as a `font` (family) token named `weight-*` | Fixed — classify font weights separately from font families. |
| R-M15 | tailwind-unused-token-report: false positives on companion variables and font weights | Fixed — attribute companion variables and font-weight references. |
| R-M16 | tailwind-unused-token-report: incomplete utility prefix lists cause false "unused" results | Fixed — cover the reported missing utility prefixes. |
| R-M17 | mongoose-query-index-report: false positive for an index on an array element | Fixed — avoid claiming an array field index for an element-key query. |
| R-M18 | mongoose-query-index-report: an imported alias picks a same-named local model's schema | Fixed — match the imported alias by module as well as name. |
| R-M19 | mongoose/6-to-8: `Model.mapReduce()` gets no TODO (also `mongoose.Promise = ...`, `doc.id = ...`) | Deferred in part — `mapReduce` now gets a TODO; `mongoose.Promise` and `doc.id` writes do not. |
| R-L1 | tailwind-3 model: the create-next-app config shape counts as "dynamic", which blocks the whole migration | Deferred |
| R-L2 | tailwind/3-to-4: deprecated utilities are not replaced | Deferred |
| R-L3 | Convention: the report packages sit outside `packages/<fw>/<major>`, and the root `package.json` workspaces were edited | Deferred |
| R-L4 | Convention: no factory and no major check in any of the four models | Deferred |
| R-L5 | Convention: the tests are fact-snapshot dumps, not one-rule specs | Deferred |
| R-L6 | Strictness: edit helpers return `null` or `undefined` instead of throwing | Deferred |
| R-L7 | Misc: the mongoose-8 model encodes v6 callback knowledge, and other small inconsistencies | Deferred |

## Node cache refactor

| ID | Finding | Disposition |
| --- | --- | --- |
| C-H1 | react-router/6, react-router/7 and remix: route helpers rebuild the whole app on every call, so a pass over all routes is quadratic | Fixed — per-model app snapshot with an inbound link index; no module-level AST cache. |
| C-M1 | The no-module-node-caches check misses a cache in a module-level closure and a static class field | Fixed — check static fields and locals captured by closures returned from module-level IIFEs. |
| C-M2 | Other models now rescan files on every lookup (not timed) | Deferred |
| C-M3 | vue/vuex: the shared SFC block registry grows for the whole run | Deferred |
| C-L1 | Route and app records are new objects on every call | Fixed — record identity is stable within each model instance's snapshot. |
| C-L2 | `version.ts` `checked` is keyed by filename | Deferred |
| C-L3 | hono/3-to-4 import plans are keyed by `filename + text` and mutated with `Object.assign` | Deferred |
| C-L4 | `pretest` now runs the TypeScript-based check before every `npm test` | Deferred |

# Handoff: Hono models by major

## Goal

Hono framework models for jssg codemods in the public monorepo
https://github.com/devagrawal09/codemod-models, one package per major, plus a
migration package, following `/mnt/project-files/framework-models/CONVENTIONS.md`:

- `@codemod-models/hono-4` (`packages/hono/4`): the major codemod-app uses.
- `@codemod-models/hono-3` (`packages/hono/3`): the previous major.
- `@codemod-models/hono-3-to-4` (`packages/hono/3-to-4`): a migration workflow
  that reads with hono-3 and writes Hono 4 APIs, and exports its helpers.

Each model knows only its own major and uses only jssg public APIs
(`codemod/ast-grep`, `codemod/ast-edit`, `codemod/workflow`, `codemod/deps`).

## Done

All of it is on `main` of devagrawal09/codemod-models, authored as Dev with no
Claude attribution. Nothing is left unpushed, and no PRs were opened.

| Commit | What |
| --- | --- |
| [799bce5](https://github.com/devagrawal09/codemod-models/commit/799bce5) | `packages/hono/4`: Hono 4 model, plus `examples/list-routes` |
| [70f3856](https://github.com/devagrawal09/codemod-models/commit/70f3856) | `packages/hono/3`: Hono 3 model |
| [d4c9d27](https://github.com/devagrawal09/codemod-models/commit/d4c9d27) | `packages/hono/3-to-4`: migration, and the Hono rows in the root README |
| [1e8a5d1](https://github.com/devagrawal09/codemod-models/commit/1e8a5d1) | hono-3-to-4: warn on each path written into a path-less `use()` (Dev's call) |

Spec counts, all passing, with `tsc --noEmit` clean in each package:
hono-4 52, hono-3 59, hono-3-to-4 16.

What the models read: apps (`new Hono()`, chains, imports across files, apps
returned from functions, parameters typed `Hono`), routes, middleware, mounts,
the whole route table through `route()` mounts in other files, handlers and
their context uses, responses with status, validators, `HTTPException`, RPC
clients (`hc<typeof app>`), adapters (`handle()`, `export default app`,
`app.fetch`). Edit helpers: add/remove/rename routes, add middleware. hono-4
also exports `MODULE_OF` (which entry point each export lives in). hono-3 adds
`findAppUses` for the members 3 has beyond routing (`head`, bare `route(path)`,
`showRoutes`, `routerName`, `handleEvent`, `fire`).

What the migration rewrites: `c.jsonT` → `c.json`; `c.stream`/`c.streamText` →
`hono/streaming`; `c.cookie`/`c.req.cookie` → `hono/cookie`; `c.runtime` →
`getRuntimeKey()`; `c.req.headers` (and body, signal...) → `c.req.raw.*`;
`app.head()` removed; bare `app.route(path)` → `basePath`; `showRoutes`,
`routerName` → `hono/dev`; `handleEvent` → `fetch`; path-less `use()` gets 3's
path written out (with a warning); `hono/nextjs` → `hono/vercel` and
`handle(app, path)` → `handle(new Hono().route(path, app))`;
`LambdaFunctionUrlRequestContext` → `ApiGatewayRequestContextV2`.

Tried on codemod-app (`codemod/codemod-app`, `packages/api/src/entries/hono/app.ts`):
the Hono 4 model reads the API app's 45 route-table entries with every path
static, and the vercel adapter, in about 9 s. `examples/list-routes` prints the
whole list. Only the `registry` and `agent` mounts stay unresolved, since they
are `OpenAPIHono` apps from `@hono/zod-openapi`.

## Decisions

- **Settled by Dev (Dec 2):** path-less `app.use(mw)` keeps Hono 3's behavior
  ("Keep v3 with a warning"). The migration writes the path (`"/"` or the path
  of the call before it) and logs file:line suggesting `"*"`.
- **Pushed back, not applied:** the coordinator suggested writing a sub-app's
  base path (`api.use("/api", mw)`). `use()` paths are relative to the base
  path in both majors, so that would run on `/api/api`. Verified by running
  Hono 3.12.12 and 4.13.23. The migration writes `"/"`, and a spec covers it.
  Nothing from Dev on this yet.
- **No decisions waiting on Dev** beyond that.

## Not done

- Models for Hono's satellite packages codemod-app uses: `@hono/zod-openapi`
  (`OpenAPIHono`), `@hono/zod-validator`, `@hono/node-server`. My pick is
  zod-openapi first, since it hides two of codemod-app's mounts.
- An untyped context or app parameter (a helper that takes `c` with no type,
  registered nowhere the model sees) isn't tied to a handler. That needs the
  caller walk proposed on the 2.1 thread
  (`/mnt/project-files/semantic-queries/caller-walk-proposal.md`).
- No `hono-4-to-5` (Hono 5 isn't out).
- Not published to npm.

## Known issues and jssg gaps

Full lists in `packages/hono/{3,4,3-to-4}/GAPS.md`. The engine ones, for the
2.1 thread (engine/2.1, `ast_edit.ts`):

- `ensureImport`/`freshName` count `property_identifier` as taken, so a file
  with `c.stream` gets `stream as stream2`. The migration plans its own imports
  in `3-to-4/src/util.ts`.
- Two `ensureImport`s for one not-yet-committed name give a second local
  (`getCookie as getCookie2`).
- The same `Edit` object twice in one commit is reported as an overlap. The
  migration's `unique()` works around it.
- `node.getRoot()` returns a new object per call, so WeakMap caches keyed on it
  never hit. The models' version-check and import caches are slower than
  intended (correct, just not cached).
- `symbols().definition` stops at type-only imports. The models follow
  imports themselves (`importedDeclaration` in `src/bindings.ts`).
- `insertBefore` on an argument adds no comma, and a `property_identifier`
  can't be replaced with `code("json")`.

Model limits: status codes are read only from literals and consts; route()
copies the sub-app's routes at call time in Hono, while the model reads every
route in source order.

## Resume

```bash
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
# The root devDependency links ../codemod/crates/cli/npm: a codemod/codemod
# checkout on engine/2.1, next to this repo.
git clone -b engine/2.1 https://github.com/codemod/codemod ../codemod
(cd ../codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd ../codemod && cargo build -p codemod)
npm install
export CODEMOD_BINARY=$PWD/../codemod/target/debug/codemod
for d in packages/hono/4 packages/hono/3 packages/hono/3-to-4; do
  (cd $d && node --test "tests/**/*.test.ts" && npx tsc --noEmit -p .)
done
# Route list on a Hono 4 project:
(cd packages/hono/4/examples/list-routes && $CODEMOD_BINARY workflow run -w workflow.ts -t /path/to/codemod-app --dry-run --allow-dirty --no-interactive)
# Migration on a Hono 3 project:
(cd packages/hono/3-to-4 && $CODEMOD_BINARY workflow run -w workflow.ts -t /path/to/project --allow-dirty --no-interactive)
```

## Where things live

- Code, READMEs, GAPS: `packages/hono/` on main of devagrawal09/codemod-models.
- This doc: `/mnt/project-files/handoff/hono-models-by-major.md`, and a copy at
  `packages/hono/HANDOFF.md` on main.
- Conventions shared by the model threads:
  `/mnt/project-files/framework-models/CONVENTIONS.md`.
- Local clone used by this thread: `/home/user/codemod-models` (container only,
  nothing unpushed).

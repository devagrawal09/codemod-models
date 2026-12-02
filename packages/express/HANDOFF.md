# Handoff: Express framework models and the Express 4 to 5 migration

## Goal

Build the Express framework models in github.com/devagrawal09/codemod-models:

- `@codemod-models/express-4` in `packages/express/4`
- `@codemod-models/express-5` in `packages/express/5`
- `@codemod-models/express-4-to-5` in `packages/express/4-to-5`, a migration
  workflow that reads with the 4 model and writes with the 5 model

Then test the migration on real open-source Express 4 apps and run their tests
afterwards. Rules from Dev: models are community packages, one per major, and
majors never import each other. The shared contract is jssg's public APIs.
"Boil the ocean" on API coverage, and specs are readable executable tests.

## Done

Everything is pushed to `devagrawal09/codemod-models`, branch `main`:

| Commit | What |
| --- | --- |
| `afd5bb9` | 4-to-5 migration workflow; models read Express 4's exact path RegExp, untyped apps and assignment-chain exports |
| `973df9d` | Models follow apps made by helpers in other files, apps assigned later, and sources under `node_modules`; 4-to-5 README and GAPS; `app._router`, `req.params.hasOwnProperty`, `sendfile` of wildcards |
| `480c45c` | Root README rows for Express 4, 5 and 4-to-5 |

Links:

- Packages: https://github.com/devagrawal09/codemod-models/tree/main/packages/express
- 4-to-5 README, with the full rewrite table and the real-app results: `packages/express/4-to-5/README.md`
- Gaps: `packages/express/{4,5,4-to-5}/GAPS.md`

No PRs were opened, and no changes were made to the codemod engine repo.

### Specs (all passing)

| Package | Specs |
| --- | --- |
| express-4 | 76 |
| express-5 | 68 |
| express-4-to-5 | 77 |

### Real-app results (Express 5.3.0)

| App | Time | Files changed | Left for a person | Tests |
| --- | --- | --- | --- | --- |
| Express's own 4.x examples | 3.5s | 9 | 0 | 108/108, after a 2-line Content-Disposition test change upstream also made |
| Etherpad | 20s | 6 + package.json | 0 | mocha 735 passing / 6 pending, vitest 386, ts-check: same as on Express 4. Matches Etherpad's own Express 5 commit 65e7947 |
| json-server 0.17 | 3.2s | 3 + package.json | 0 | 128 passed / 1 skipped: same as on Express 4 (needed a jest/babel-jest 29 tooling bump to run at all) |
| Node-RED 5.0.10 | 55s | 31 + root package.json | 0 | 3111 of 3114 passing |

About the Node-RED results:

- The 3 failing tests use should.js assertions on `req.params`. In Express 5,
  `req.params` has no prototype, so `.should` is undefined on it.
- The 9 other failures (ssh keygen, UDP IPv6, one HTTP request protocol test)
  are environmental and fail on Express 4 too.
- I bumped Node-RED's 3 nested package.json files (under `packages/node_modules`)
  by hand, because `dependencies()` doesn't see them. This is a gap below.

The migration diffs are in `/mnt/project-files/framework-models/express-runs/`
(`etherpad.diff`, `json-server.diff`, `node-red.diff`). All the apps are
restored to their Express 4 state.

## Not done

- No migration was published to the Codemod registry. Nothing in the brief asked for it.
- `@types/express` bumps across Express-on-TypeScript monorepos were only tested on Etherpad.
- Node-RED's nested package.json files aren't bumped automatically (engine gap).
- The 3 Node-RED should.js tests aren't rewritten: `lastRequest.params.should`
  can't be traced back to `req`.
- json-server: no query parser was added. Its routers come from factory
  functions whose handlers aren't traced to an app. The diff still matched the
  tests.

## Decisions waiting on Dev (my picks are first)

1. **Paths Express 5 can't write** (`:id(\d+)`, `:path*`, `ab?cd`, groups):
   - **Pick:** rewrite them as a RegExp with named groups, so `req.params` keeps its keys.
   - Alternative: leave them for a person.
   ```js
   app.get("/users/:id(\\d+)", h)  ->  app.get(/^\/users(?:\/(?<id>\d+))\/?$/i, h)
   ```
2. **Wildcard reads:**
   - **Pick:** reads become `req.params.splat?.join("/") ?? ""`. When a handler
     can't be traced, the route falls back to the RegExp form to keep
     `req.params[0]`.
   - Alternative: always use the RegExp form, which keeps every read as it was
     but reads worse.
3. **Query parser:**
   - **Pick:** add `app.set("query parser", "extended")` to apps whose handlers
     read `req.query`, and to every app when an unregistered `(req, res)`
     function reads it. The `queryParser=simple` param opts out.
   - Alternative: never add it, and take Express 5's simple parser.
4. **Writable `req.query`:**
   - **Pick:** add a middleware that re-defines `req.query` as a plain value, on
     apps and routers whose handlers write to it.
   - Alternative: list those handlers for a person.
5. **Optional body:**
   - **Pick:** `req.body.x` becomes `req.body?.x`, except where a `req.body &&`
     or `if (req.body)` already guards it.
   - Alternative: leave it as written.
6. **Legacy response arguments:**
   - **Pick:** `res.send(x, 200)` with a numeric literal second argument is read
     as body then status.
7. **Inferred apps:**
   - **Pick:** `inferApps` is on in the migration. Registrations on untraced
     receivers count when their path starts with `/` and the handler takes
     `(req, res)`.
8. **Private router:**
   - **Pick:** `app._router` becomes `app.router`, on traced apps and on any
     `._router.stack`. In Node-RED this fixed real runtime code.
9. **TypeScript before ES2018:**
   - **Pick:** files whose tsconfig targets before ES2018 get
     `new RegExp("...")` instead of a literal, because `tsc` rejects named
     groups there.

## Resume

```sh
# engine 2.1 CLI (codemod repo, branch engine/2.1, draft PR #2533)
cd /home/user/codemod && git fetch origin engine/2.1 && git checkout FETCH_HEAD
cargo build -p codemod   # binary at target/debug/codemod

# models
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models && npm install
for p in 4 5 4-to-5; do (cd packages/express/$p && npx tsc --noEmit -p . && CODEMOD_BINARY=/path/to/codemod npm test); done

# run the migration on an Express 4 app
/path/to/codemod run /path/to/codemod-models/packages/express/4-to-5 -t /path/to/app --allow-dirty
/path/to/codemod run .../4-to-5 -t /path/to/app --allow-dirty --param queryParser=simple
```

Test apps, as used in this work (all under `/home/user/express-apps/` in the
old container, which won't survive):

- `express-examples`: the 4.x examples from expressjs/express at `2fd3d1f`.
  Test with `npx mocha --require test/support/env --check-leaks test/acceptance/`.
- `etherpad`: ether/etherpad-lite. Install with `pnpm install`, then run its
  mocha backend tests, `vitest` and ts-check.
- `json-server`: typicode/json-server 0.17. `npm ci`, then jest.
- `node-red`: node-red/node-red at tag `5.0.10`. Install with `npm install`,
  then:
  ```sh
  npm run build
  npx mocha "test/unit/_spec.js" "test/unit/**/*_spec.js" "test/nodes/**/*_spec.js"
  ```
  Bump express in `packages/node_modules/{node-red,@node-red/editor-api,@node-red/runtime}/package.json` by hand.

## Known issues and 2.1 gaps

Full lists are in each package's GAPS.md. The main ones:

- There's no lookup from a handler to the route that registers it, so the
  workflow needs two passes.
- The import graph and `dependencies()` leave out everything under
  `node_modules/`, even tracked first-party code. The models read relative
  requires there themselves; nested manifests aren't bumped.
- CommonJS: `definition` stops at `require()`, `resolveExport` returns null for
  CommonJS, and `ensureImport` writes only ESM.
- An edit on a node collides with a template that wraps the same node, unless
  the template takes it as a hole. `code()` reads `$` as a hole.
- Step captures must be JSON, `codemod/files` works only inside a step, and
  `findAll` throws on unknown kinds.
- A workflow can't ask which TypeScript target a file compiles for.

## Artifacts

- Code, READMEs, GAPS: `devagrawal09/codemod-models` main, `packages/express/`
- This doc: `/mnt/project-files/handoff/express-models.md`, plus a copy at
  `packages/express/HANDOFF.md`
- Real-app diffs: `/mnt/project-files/framework-models/express-runs/`
- Conventions followed: `/mnt/project-files/framework-models/CONVENTIONS.md`

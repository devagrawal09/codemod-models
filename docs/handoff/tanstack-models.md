# Handoff: TanStack framework models (Router 1, Start 1, Query 4, Query 5)

Thread: "Build the TanStack Router framework model" (Dec 2, 2026). Stopped at Dev's request
("push all your work pending and otherwise to github along with detailed handoff docs. if there is
any ongoing work stop it"). No work was in progress when it stopped.

## Goal

Build JSSG framework models for TanStack as community packages, on public jssg APIs only (Dev:
"no models build into jssg. always community"; "the contract is whatever existing types and
expectations from workflows we already have"). Order Dev set: TanStack Router first, "then
tanstack start and query". Later rules from Dev: "split all by major. duplication in api is fine,
they can always share the underlying logic whenever its identical"; "separate packages";
"also codemod-models not jssg-models". Tests are readable executable specs, one rule per test.

## What's done (all of it is on GitHub)

Everything lives in **https://github.com/devagrawal09/codemod-models**, branch `main`. The models
thread subtree-merged each package with its history, so these commits (authored as Dev) are on
`main` with the same hashes:

| Package | Path in repo | Commits from this thread | Specs (local, at handoff) |
| --- | --- | --- | --- |
| `@codemod-models/tanstack-router-1` | `packages/tanstack-router/1` | `4e31f88` model, `43ee558` Router 1 only + node helpers for Start, `0917714` `{ checkVersion: false }` | 31 pass |
| `@codemod-models/tanstack-start-1` | `packages/tanstack-start/1` | `029bebe` model, `78d337c` Start 1 only, `8fd85c6` `{ checkVersion: false }` | 19 pass |
| `@codemod-models/tanstack-query-4` | `packages/tanstack-query/4` | `1670bed` model | 23 pass |
| `@codemod-models/tanstack-query-5` | `packages/tanstack-query/5` | `34341d0` model | 19 pass |

After the merge the models thread made its own commits on top (renamed `@jssg-models` imports to
`@codemod-models`, nested packages as `packages/<fw>/<major>`, let example specs find a hoisted
`codemod`: `fdf1373`, `d078a4a`). So the repo copies differ slightly from the local working copies
in `/home/user/fm/*`; **the repo is the source of truth.**

No PRs were opened and no Linear issues touched. The engine checkout used for tests
(`/home/user/codemod`, `engine/2.1` at `0701ef8`) has no local commits; it is already on GitHub.

### What each model does

- **Router 1** (React, Solid, Vue adapters): projects and generator config (tsr.config.json,
  bundler plugin options), file routes and ids matching TanStack's generator, route definitions,
  loaders, search validators, navigations (`<Link>`, `useNavigate`, `redirect`, ...), route reads.
  Edits: `addRoute`, `moveRoute` (files, ids, every literal `to`/`from`, param renames),
  `removeRoute`, `setRouteOption`. `./tree` entry: `generateRouteTrees(projects)` runs `tsr
  generate` as a shell task. Example: `examples/rename-route`.
- **Start 1** (builds on Router 1): eras inside 1.x (`vinxi` <=1.120 or `@tanstack/start`,
  `vite-beta` 1.121-1.131, `v1` >=1.132; validator method is `inputValidator` 1.132-1.170.14,
  `validator` otherwise), config/entries, server functions, middleware, environment functions,
  server routes in all three shapes. Edits: `migrateValidator`, `migrateServerRoute` (into
  `createFileRoute()({ server: { handlers } })`), `addServerRoute`, `addServerFn`. Example:
  `examples/upgrade-start`.
- **Query 5** (react, solid, vue, svelte, angular-experimental, core): queries of every kind incl.
  `useQueries` entries and client fetch methods, `queryOptions()` sources across files, mutations,
  clients, client calls, keys followed through key factories/consts/spreads across files (`shared`
  parts). Edits: `setOption`/`removeOption`/`renameOption`, `renameQueryKey` (edits a factory once;
  `unsure: "throw" | "skip"`), `toQueryOptions` (locals become parameters; Solid/Angular getters
  kept). Example: `examples/rename-query-key`.
- **Query 4** (react, solid, vue, svelte, core): same API plus Query 4's positional forms
  (`useQuery(key, fn, opts)`, `useMutation(fn, opts)`, key-first filters
  `invalidateQueries(['todos'], { exact })`, `fetchQuery(key, fn)`), records carry
  `form: "options" | "positional"`, Solid key accessors (`() => [...]`). Extra edit:
  `toOptionsForm` (positional call to one options object, keeps multiline layout). `setOption` on
  a positional call with no options object appends one. `toQueryOptions` is React only (only
  `@tanstack/react-query` exports `queryOptions()` in 4.x).

Each package has README.md (API tables, before/after examples) and GAPS.md (jssg gaps + a
"callback rules" section for the caller-walk proposal).

## What's not done

- **Query 4 to 5 migration workflow** (`packages/tanstack-query/4-to-5`, importing both models):
  not started; Dev never asked for it. Natural next piece.
- Router: virtual file routes throw; edit helpers cover file routes only; `moveRoute` leaves
  runtime-built `to` strings and non-destructured param reads (`params.postId` in a loader).
- Start: function-built handlers (`.methods((api) => ...)`) throw; vinxi `app/` to `src/` file
  move and `app.config.ts` to vite config not done; `registerGlobalMiddleware()` to
  `createStart({ requestMiddleware })` not done; tree footer before 1.132.
- Query: `.vue`/`.svelte` files aren't parsed; clients from router context / parameters / `this`
  are only found with `{ unresolved: true }`; `toQueryOptions` in Query 4 doesn't check that the
  React Query 4.x release has `queryOptions()` (4.44 does).

## Decisions waiting on Dev

1. **Build the Query 4 to 5 migration?** Options: (a) build it now on both models (my pick: it is
   the codemod most people would run, and both models already read everything it needs: positional
   forms, `cacheTime`, `keepPreviousData`, `useErrorBoundary`, `isLoading`/`'loading'`); (b) leave
   it to TanStack's own codemod.
2. **Solid Router 2 / Solid Start 2 models?** Both are pre-release (solid-router 2.0.0-rc.12,
   solid-start 2.0.0-rc.3 at the time). Router 1 and Start 1 now throw on them. Options: (a) wait
   for stable (my pick); (b) build `tanstack-router-2`/`tanstack-start-2` now against the RCs.

## Resume

```sh
# repo (the models thread owns it; clone next to an engine/2.1 checkout of codemod)
git clone https://github.com/devagrawal09/codemod-models
git clone -b engine/2.1 https://github.com/codemod/codemod
(cd codemod/crates/cli/report-ui && pnpm install && pnpm run build)   # the CLI embeds its dist/index.html
(cd codemod && cargo build -p codemod)
cd codemod-models && npm install
# one package's specs (each spec runs a real workflow on the quickjs host)
cd packages/tanstack-query/5
CODEMOD_BINARY=../../../../codemod/target/debug/codemod npm test
npm run typecheck
```

Single file: `CODEMOD_BINARY=... node --experimental-strip-types --no-warnings --test tests/write.test.ts`.

## Known issues and jssg gaps (details in each GAPS.md)

- `code()` adds a `;` to a statement; models strip it to keep a semicolon-less file's style.
- `ensureImport()` writes `;` and single quotes for a new import, and inserts after the last
  import, so it overlaps a `remove()` of that import (Start replaces the import instead).
- `remove()` of a statement leaves a doubled blank line; Start widens the edit by one newline.
- `insertAfter()` on an object property adds a line, not a list item; models write the comma as
  plain text through edit byte offsets.
- Cross-file nodes: `getRoot().filename()` is an absolute temp path; use `relativeFilename()`.
- Workflow bodies can't import step-only modules, hence the separate `./tree` entries.
- Callback rules the caller-walk proposal would replace: router context `queryClient`, loader and
  server handler parameters, server functions passed as values, `useServerFn()` results, options
  passed through props, custom hooks wrapping queries.

## Where everything lives

- Code: https://github.com/devagrawal09/codemod-models (`main`), paths above.
- Bundles + README + GAPS as handed over: `/mnt/project-files/framework-models/tanstack-router-1/`,
  `tanstack-start-1/`, `tanstack-query-4/`, `tanstack-query-5/` (the `.bundle` files there still
  name the packages `@jssg-models/...` for Router and Start; the repo has the renamed versions).
- Shared conventions: `/mnt/project-files/framework-models/CONVENTIONS.md`.
- Working notes: `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RDMDeSBu7XiLRjiEZuVv5Wc/working-notes.md`.
- Local working copies (ephemeral container): `/home/user/fm/tanstack-{router-1,start-1,query-4,query-5}`.

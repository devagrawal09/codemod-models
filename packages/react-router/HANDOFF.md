# Handoff: React Router framework model

Thread: "Build the React Router framework model" (codemod channel). Handed off Dec 2, 2026.

## Goal

Build a jssg framework model for React Router. It should be a community package that uses only public
jssg 2.1 APIs (no new "model contract"), with both sides:

- **Read:** routes wherever an app declares them, loaders and actions, links and navigation, params, loader data.
- **Write:** edit helpers that return `CommitChange[]` for `commitChanges()`, including file moves for file routes.

Versions: React Router 7, React Router 6, and the Remix 2 lineage that 7 absorbed. The rules followed were
`/mnt/project-files/framework-models/CONVENTIONS.md` and Dev's "no models in jssg, always community".

## What's done (all on GitHub)

Nothing from this thread is unpushed.

- **This thread's commit:** `06b437d` "React Router model: routes, links, params, data sources, and route edits
  for v7, v6 and Remix 2", authored as Dev. It is in `devagrawal09/codemod-models` `main`'s history.
- **Monorepo import:** another thread imported it with history as `dfed837` "Add packages/react-router from the
  react-router model's repo".
- **Split:** that thread then split it into three packages, `9713685` "Split React Router into react-router-6,
  react-router-7 and remix-2". Next, `d078a4a` nested them by framework.
- **Where the code lives now:**
  - https://github.com/devagrawal09/codemod-models/tree/main/packages/react-router/7 (`@codemod-models/react-router-7`)
  - https://github.com/devagrawal09/codemod-models/tree/main/packages/react-router/6 (`@codemod-models/react-router-6`)
  - https://github.com/devagrawal09/codemod-models/tree/main/packages/remix/2 (`@codemod-models/remix-2`)
- **No PR:** none was opened. The repo takes commits on `main` directly.

The work as this thread left it was one package, `@jssg-models/react-router`, covering all three versions.
At that commit:

- **Spec runs:** 58 of 58 specs passed through the real engine (`runWorkflow`, quickjs host, an engine/2.1
  debug build).
- **Typecheck:** clean.
- **What it held:**
  - **Readers:** `routes`, `findRoutes`, `routeOf`, `routeById`, `routeForUrl`, `parentOf`, `descendantsOf`,
    `routeTree`, `isRouteModule`, `entryPointRules`, `findLinks`, `linksTo`, `links` (a `Lookup` for
    `crawl`/`join`), `findParamUses`, `dataSourceOf`, `apiOf`, `appOf`, `versionOf`.
  - **Edits:** `renameRoutePath`, `renameParam`, `addRoute`, `removeRoute`, `ensureApi`, each with a
    `can<X>` check.
  - **Route sources:** `routes.ts` (route/index/layout/prefix/flatRoutes), flat file routes (Remix 2 and 7's
    `flatRoutes()`), `root.tsx`, route objects (`createBrowserRouter` and the other creators, `useRoutes`, `lazy`),
    and `<Routes>`/`<Route>`/`createRoutesFromElements`.
  - **Example:** `examples/descriptive-params/workflow.ts` renames `:id` to `:userId`. It is tested end to end.

## What's not done

- **The split wasn't re-checked here.** This thread did not re-run the specs on the three split packages,
  because the split happened in another thread after this one finished. Run them first; the steps are below.
- **Nothing is published to npm.**
- **No migration packages.** There is no `react-router-6-to-7` and no `remix-2-to-react-router-7`. Each would be
  its own package reading with the old major's model and writing with the new one's, per the repo's README.
- **Not read yet:** `remix.config.js` `routes(defineRoutes)`, `@react-router/remix-routes-option-adapter`,
  non-literal route paths, route arrays built by function calls, and spreads in `routes.ts` other than
  `prefix()`/`flatRoutes()`. These land in `appOf(node).skipped` with a reason. The model never guesses at them.
- **Alias imports aren't rewritten.** When a file route moves, alias imports of it (`~/routes/users`) stay
  unchanged. Relative imports are rewritten.

## Decisions waiting on Dev

None from this thread. Two open questions came up while building it.

1. **Should React Router models join the callback-rule / caller-walk proposal on the 2.1 thread?** GAPS.md
   ("Callback rules and entry-point parameters") lists what React Router would declare: route module exports
   as entry points, loader `params` as URL segments, `Component`/`element` as rendered, `lazy()` modules,
   and URL arguments resolved through `links()`.
   - **My pick:** yes, once Dev decides on that proposal. Until then, `entryPointRules()` and `links()` already
     cover it, with the codemod passing and joining them itself.
2. **Should jssg get a `moveModule()` that rewrites importers, aliases included?**
   - **Option A:** keep the model's own rewrite through `importers` (relative only).
   - **Option B:** add it to jssg.
   - **My pick:** B, because every file-route framework model (Next, TanStack Router, Remix) needs it.

## Exact steps to resume

These commands come from the monorepo README's "Developing" section:

```bash
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
git clone -b engine/2.1 https://github.com/codemod/codemod ../codemod
(cd ../codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd ../codemod && cargo build --release -p codemod --bin codemod)
npm install
export CODEMOD_BINARY=../codemod/target/release/codemod
npm test --workspace packages/react-router/7
npm test --workspace packages/react-router/6
npm test --workspace packages/remix/2
npm run typecheck --workspace packages/react-router/7
```

To look at this thread's original single-package version:

```bash
git clone /mnt/project-files/framework-models/react-router/react-router.bundle react-router
# or: git -C codemod-models show 06b437d --stat
```

## Known issues and gaps

The full list is in each package's GAPS.md.

- **ast-edit comma bug:** `insertAfter` in a one-item, one-line list drops the comma. `appendItem()` in
  `src/edits.ts` works around it. jssg should add the separator itself.
- **moveFile doesn't fix imports:** `movesWithImports()` rewrites relative specifiers through `importers`.
  Aliases are not covered.
- **No shared `root(path)` for a step:** the model parses other files itself.
- **No documented per-step cache:** route trees are cached in module state per worker.
- **Namespace import definitions:** `symbols().definition` for `* as RR` is the `import_clause`.
- **`resolveModule` paths:** it returns absolute paths, where everything else is target-relative.
- **`kind()` typing:** it includes `number`, so `String(node.kind())` is used.
- **`runCallback` limit:** it keeps only edits to the file under test, so specs use `runWorkflow` with a generated
  workflow (`tests/helpers.ts`). `host` must be `"quickjs"`.
- **Typegen files:** `./+types/<route>` isn't in the target, so params are read by syntax, not types.

## Where every artifact lives

- **Monorepo packages:** `devagrawal09/codemod-models`, under `packages/react-router/7`,
  `packages/react-router/6` and `packages/remix/2` on `main`.
- **Bundle of this thread's single-package repo:**
  `/mnt/project-files/framework-models/react-router/react-router.bundle`, with README.md and GAPS.md beside it.
- **Shared conventions:** `/mnt/project-files/framework-models/CONVENTIONS.md`.
- **Original working copy (lost with the container):** `/home/user/framework-models/react-router`. It is clean,
  and its only commit is `06b437d`.
- **This doc:** `/mnt/project-files/handoff/build-react-router-framework-model.md`, also committed as
  `packages/react-router/HANDOFF.md` on `main`.

# jssg gaps hit by the Remix 2 model

One line each: what the model needed, the workaround, what jssg would need.

- **No "the root of file X" for the step.** The model parses other files itself (`parse({ text: files.read(p), path: p })`), so its nodes come from separate roots. Edits and lookups work on them, but each parse is extra work and nodes aren't the callback's own objects (compare by range or `key()`). jssg: a cached `root(path)` shared by the step.
- **No documented per-step cache.** The route tree is read once per worker and kept in module state, which is right only because every step gets fresh workers and the target doesn't change within a step. jssg: document that, or give models a step-scoped cache.
- **`symbols().definition` for a namespace import is the `import_clause`** (`* as RR`), not the `namespace_import`; for named imports it's the specifier. Workaround: look for `namespace_import` inside the clause too. jssg: a consistent definition node per binding kind.
- **`symbols().resolveModule` answers absolute paths**, while `files.*` and `relativeFilename()` use target-relative ones. Workaround: strip the root's prefix. jssg: a relative answer, or an option.
- **`moveFile` doesn't fix imports.** Renaming a file route moves its module, and every relative import of it (and relative imports inside moved folders) must change. Workaround: `importers` lookup + recomputed relative specifiers; alias imports (`~/routes/users`) are not rewritten. jssg: a `moveModule()` that rewrites importers, aliases included.
- **`SgNode.kind()` is typed `Kinds<TypesMap>`, which includes `number`**, so `.endsWith()` or `RegExp.test(kind)` don't typecheck. Workaround: `String(node.kind())`.
- **`runCallback` keeps only edits to the file under test**, and most model edits span files. Tests use `runWorkflow({ host: "quickjs" })` with a generated workflow per snippet (`tests/helpers.ts`). `host` defaults to `"node"` for TypeScript workflows, so specs pass `"quickjs"` to run in the engine `codemod run` uses.
- **Not read:** `remix.config.js` `routes(defineRoutes)` and `remix-flat-routes` routes. Only `app/root` and the flat files under `app/routes` are read, and the model reports no `skipped` entry for config routes yet.
## Callback rules and entry-point parameters

Where the model would declare framework behavior if jssg grows callback rules or entry-point parameter values (proposal on the 2.1 thread; nothing here depends on it).

- **Route module exports are called by Remix.** `entryPointRules(node)` already returns `EntryPointRule`s for each route module (`loader`, `action`, `clientLoader`, `clientAction`, `default`, `ErrorBoundary`, `HydrateFallback`, `meta`, `links`, `headers`, `handle`, `shouldRevalidate`). Today a codemod has to pass them to `entryPoints()` itself.
- **Loader and action parameters come from the router.** `loader({ params, request, context })`: `params` holds the route's params (`route.params`). An entry-point parameter declaration would let `dataflow` and `typeOf` know `params.id` is a URL segment of a specific route, instead of the model matching `params` by syntax.
- **`useNavigate()`'s result, `redirect()`, `<Link to>` and `useSubmit()`'s `action` take URLs that resolve to routes.** A rule "argument N is a URL resolved by lookup L" would let a crawl go from a navigation site to the route module; today `links()` is a separate lookup a codemod has to join in.

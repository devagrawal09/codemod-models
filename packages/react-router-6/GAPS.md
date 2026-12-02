# jssg gaps hit by the React Router 6 model

One line each: what the model needed, the workaround, what jssg would need.

- **ast-edit `insertAfter` in a one-item, one-line list drops the comma.** `[{ path: "a" }]` plus `insertAfter(item, …)` gives `[{ path: "a" }\n  { path: "b" }]`, a syntax error. Two-item and multi-line lists are fine. Workaround: `appendItem()` in `src/edits.ts` rebuilds a one-item list. jssg: insert the separator when the list has none yet.
- **No "the root of file X" for the step.** The model parses other files itself (`parse({ text: files.read(p), path: p })`), so its nodes come from separate roots. Edits and lookups work on them, but each parse is extra work and nodes aren't the callback's own objects (compare by range or `key()`). jssg: a cached `root(path)` shared by the step.
- **No documented per-step cache.** The route tree is read once per worker and kept in module state, which is right only because every step gets fresh workers and the target doesn't change within a step. jssg: document that, or give models a step-scoped cache.
- **`symbols().definition` for a namespace import is the `import_clause`** (`* as RR`), not the `namespace_import`; for named imports it's the specifier. Workaround: look for `namespace_import` inside the clause too. jssg: a consistent definition node per binding kind.
- **`symbols().resolveModule` answers absolute paths**, while `files.*` and `relativeFilename()` use target-relative ones. Workaround: strip the root's prefix. jssg: a relative answer, or an option.
- **`SgNode.kind()` is typed `Kinds<TypesMap>`, which includes `number`**, so `.endsWith()` or `RegExp.test(kind)` don't typecheck. Workaround: `String(node.kind())`.
- **`runCallback` keeps only edits to the file under test**, and most model edits span files. Tests use `runWorkflow({ host: "quickjs" })` with a generated workflow per snippet (`tests/helpers.ts`). `host` defaults to `"node"` for TypeScript workflows, so specs pass `"quickjs"` to run in the engine `codemod run` uses.
- **Not read (reported in `app.skipped`, never guessed):** route paths that aren't string literals and route arrays built by function calls. `<Routes>` nested inside another route's element (descendant routes) read as top level.
## Callback rules and entry-point parameters

Where the model would declare framework behavior if jssg grows callback rules or entry-point parameter values (proposal on the 2.1 thread; nothing here depends on it).

- **`loader({ params, request })` parameters come from the router.** `params` holds the route pattern's params (`route.params`). An entry-point parameter declaration would let `dataflow` and `typeOf` know `params.id` is a URL segment of a specific route, instead of the model matching `params` by syntax.
- **`Component`, `element`, `errorElement` and `ErrorBoundary` on route objects and `<Route>`s are rendered when the route matches.** A rule "property `Component` of a route object is called" would put those components on the call graph, so dead-code crawls stop treating `function User()` (used only in `element={<User />}`) as unreachable.
- **`lazy: () => import("./x")` makes the module's `loader`, `action` and `Component` entry points.** `entryPointRules(node)` returns them today; a codemod has to pass them to `entryPoints()` itself.
- **`useNavigate()`'s result, `redirect()`, `<Link to>` and `useSubmit()`'s `action` take URLs that resolve to routes.** A rule "argument N is a URL resolved by lookup L" would let a crawl go from a navigation site to the route's loader and component; today `links()` is a separate lookup a codemod has to join in.

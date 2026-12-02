# jssg gaps hit by the Vue Router 3 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No Vue grammar.** A `.vue` file is HTML to jssg, with its script and template expressions as text. Workaround: `src/sfc.ts` and `src/template.ts` (copied from the Vue 2 model) parse each block behind a `/*@vue-block:N*/` marker and tokenize the template. Needed: a Vue grammar, or an embedded-language API that parses a block and maps nodes and edits back.
- **Blocks from different copies of the reader collide.** Each Vue-family model has a copy of `sfc.ts`. Workaround: every copy is the same canonical reader, which keeps the block registry, id counter and SFC cache on `globalThis` under `Symbol.for("@codemod-models/vue-sfc")`. Needed: block parsing in jssg, so there is one registry.
- **symbols() can't analyze a parsed block.** `import router from "@/router"` in a `.vue` script can't be followed to the module that makes the router. Workaround: in `.js`/`.ts` files `symbols().definition` follows the import; in a `.vue` block the default import of a module whose path ends in `router` (`./router`, `@/router/index`) is taken as the router. Needed: `symbols()` over parsed text, and path aliases (`@/`) from the bundler config.
- **Grammar-specific kinds throw in `findAll`.** `{ kind: "satisfies_expression" }` or `{ kind: "type_identifier" }` on a JavaScript tree throws "not configured" instead of matching nothing, and a `.vue` block may be either language. Workaround: `findAllKinds` runs one `findAll` per kind inside `try`. Needed: unknown kinds that match nothing (or a `hasKind(lang, kind)`).
- **`runCallback` can't select `.vue` files**, since no language owns the extension. Workaround: the tests run a real workflow (`tests/harness.ts`) with `runWorkflow`. Needed: a file selector for `runCallback`.
- **The nearest package that declares a dependency.** The version check must skip a nested package.json that doesn't declare vue-router. Workaround: `packages({ all: true })`, filtered to those declaring it, longest dir first. Needed: `dependencies().ownerOf(path, name)`.

## Callback rules

Where the model would declare "argument N is called with value V" (or an entry point's parameters), if jssg grows that. Today each is resolved by hand from the call site.

- `router.beforeEach(fn)`, `beforeResolve(fn)`: `fn(to: Route, from: Route, next)`. `afterEach(fn)`: `fn(to: Route, from: Route, failure?)`.
- A record's `beforeEnter(to, from, next)`, `redirect(to)` and `props(route)`: the first parameter is a Route.
- `beforeRouteEnter(to, from, next)`, `beforeRouteUpdate`, `beforeRouteLeave` in a component (and in its mixins): `to`/`from` are Routes; `beforeRouteEnter`'s `next(cb)` calls `cb(vm)` with the component instance.
- `router.onReady(cb, errorCb)`: `cb()` once the initial navigation resolves, `errorCb(error)`. `router.onError(cb)`: `cb(error)`.
- `router.push(location, onComplete, onAbort)` and `replace`: `onComplete(route: Route)`, `onAbort(error)`; the promise form resolves with the Route.
- `scrollBehavior(to, from, savedPosition)`: Routes and `{ x, y } | null`.
- A `$route` watcher (`watch: { $route(to, from) {} }` or `this.$watch("$route", ...)`): Routes.
- Entry-point values: `this.$router` and `this.$route` in every component of an app whose root has `router` in its options; a record's `component` receives `props` from the route when the record says `props: true`.

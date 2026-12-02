# jssg gaps hit by the Vue Router 4 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No Vue grammar.** A `.vue` file is HTML to jssg. Workaround: `src/sfc.ts` and `src/template.ts` (copied from the Vue 2 model) parse each block behind a `/*@vue-block:N*/` marker and tokenize the template. Needed: a Vue grammar, or an embedded-language API that parses a block and maps nodes and edits back.
- **Blocks from different copies of the reader collide.** Each Vue-family model has a copy of `sfc.ts`. Workaround: every copy is the same canonical reader, which keeps the block registry, id counter and SFC cache on `globalThis` under `Symbol.for("@codemod-models/vue-sfc")`. Needed: block parsing in jssg, so there is one registry.
- **symbols() can't analyze a parsed block.** A router imported into a `.vue` script can't be followed to its `createRouter()`. Workaround: `symbols().definition` in `.js`/`.ts`; in a `.vue` block, the default import of a module whose path ends in `router`. Needed: `symbols()` over parsed text, and bundler path aliases.
- **Grammar-specific kinds throw in `findAll`** on a tree of another language (`type_identifier` on JavaScript). Workaround: one `findAll` per kind inside `try`. Needed: unknown kinds that match nothing.
- **`runCallback` can't select `.vue` files.** Workaround: the tests run real workflows with `runWorkflow`. Needed: a file selector for `runCallback`.

## Editing

- **`ensureImport` aliases a name asked for twice.** It keeps the imports it added per file and counts them as taken, so a second `ensureImport(node, { name: "createRouter" })` in the file returns `createRouter2` and imports it again. It also counts property names as taken: with `config.START_LOCATION` anywhere in the file, `START_LOCATION` comes back as `START_LOCATION2`, though a property never clashes with an import. Workaround: callers ask once per name per file and keep the local name; a caller that rewrites the clashing property can rename the alias back afterwards. Needed: `ensureImport` returning the name it already added for the same module and export, and ignoring `property_identifier`s.
- **`insertBefore` on a single-line object adds no comma.** `insertBefore(firstEntry, "history: h")` in `{ routes: [] }` writes `{ history: hroutes: [] }`. Workaround: `addOption` adds `, ` to the Edit's `insertedText` when it lacks one. Needed: list-aware `insertBefore`/`insertAfter`.
- **Template edits are text splices.** No HTML edit can stand for "wrap this element" or "move these attributes", and the HTML tree breaks on `<` in `{{ }}`. Workaround: `renderLinkAs` and `slotRouterView` return `Splice`s on the file text, turned into edits by `spliceEdits`. Needed: the same Vue grammar, with node edits.

## Callback rules

Where the model would declare "argument N is called with value V" (or an entry point's parameters), if jssg grows that. Today each is resolved by hand from the call site.

- `router.beforeEach(fn)`, `beforeResolve(fn)`: `fn(to: RouteLocationNormalized, from: RouteLocationNormalizedLoaded, next?)`. `afterEach(fn)`: `fn(to, from, failure?: NavigationFailure)`.
- A record's `beforeEnter(to, from, next?)` (or an array of them), `redirect(to)` and `props(route)`: the first parameter is a route location.
- `beforeRouteEnter/Update/Leave(to, from, next?)` in a component, and `onBeforeRouteLeave(fn)`/`onBeforeRouteUpdate(fn)`: `fn(to, from, next?)`; `beforeRouteEnter`'s `next(cb)` calls `cb(vm)` with the component instance.
- `router.isReady()`: resolves with nothing once the initial navigation is done. `router.onError(fn)`: `fn(error, to, from)`.
- `router.push(...)`/`replace(...)`: resolves with `NavigationFailure | undefined`.
- `scrollBehavior(to, from, savedPosition)`: route locations and `{ left, top } | null`.
- `useRouter()`/`useRoute()` return the app's router and current route; `useLink(props)` returns `{ route, href, isActive, isExactActive, navigate }`.
- `<RouterLink custom v-slot="{ href, route, navigate, isActive, isExactActive }">` and `<RouterView v-slot="{ Component, route }">`: the slot's parameters.
- Entry-point values: `this.$router` and `this.$route` in every component of an app that ran `app.use(router)`.

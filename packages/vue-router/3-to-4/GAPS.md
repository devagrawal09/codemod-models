# jssg gaps hit by the Vue Router 3 → 4 migration

Each line covers what the migration needed, the workaround, and what jssg would need. The reading gaps of the two models are in [../3/GAPS.md](../3/GAPS.md) and [../4/GAPS.md](../4/GAPS.md).

## Editing

- **Overlapping edits across stages of a `.vue` file.** Script edits lifted with `liftEdits` replace a whole block, template-element splices change the same file, and import edits read what the other edits leave (is `VueRouter` still used?). Workaround: `migrate` commits each stage to text with `commitEdits`, re-parses it (`parse("html", text)`), runs the next stage on that, and returns the final text as edits on the original root with `rewriteEdits(root, text)`. Needed: edits on a parsed block that commit together with the file's other edits, and a way to plan on the result of edits not yet committed.
- **`ensureImport` aliases a name asked for twice, and counts property names as taken.** Two routers in a file got `createRouter` and `createRouter2`, and `VueRouter.START_LOCATION` → `START_LOCATION2`. Workaround: `importingOnce()` caches each name's local name per file for one `migrate` run, and `unaliasPlan` renames an alias back when nothing in the file binds the name once the statics are rewritten. Needed: `ensureImport` returning the name it already added, and ignoring `property_identifier`s.
- **`ensureImport`'s state outlives the call that asked.** It remembers the imports it added per file for the whole callback, so calling the helpers once to list manual steps and again to make edits picks fresh names the second time. Workaround: one `migrate()` call per file returns both. Needed: import state scoped to a set of edits (or reset when they commit).
- **`insertBefore` on a single-line object adds no comma** (`{ history: hroutes: [] }`). Workaround: the Vue Router 4 model's `addOption` patches the Edit's `insertedText`. Needed: list-aware `insertBefore`/`insertAfter`.
- **Removed statements leave blank lines.** `remove(statement)` takes the statement, not its line, so removing `import Vue` and `Vue.use(VueRouter)` leaves empty lines behind. Workaround: when the original had no run of blank lines, runs of them are collapsed to one. Needed: `remove()` taking the statement's own line.

## Reading

- **No Vue grammar, and `runCallback` can't select `.vue` files.** Workaround: the copied reader in both models, and tests that run a workflow (`tests/harness.ts`) with `runWorkflow`. Needed: a Vue grammar and a file selector for `runCallback`.
- **A router imported into a `.vue` component.** `this.$router` is recognized by name; an `import router from "@/router"` in a `.vue` script is taken as a router only by its module path, since `symbols()` can't analyze parsed blocks and doesn't read bundler aliases. Needed: `symbols()` over parsed text, and path aliases.

## Workflows

- **A file's owning package.** Files of a nested package already on Vue Router 4 must be left alone. Workaround: `routerOwner()` walks `dependencies().packages({ all: true })` for the nearest package.json declaring vue-router. Needed: `dependencies().ownerOf(path, name)`.
- **Values between steps.** The routers' `linkActiveClass` is read in one step and passed as options to the rewrite step through the step's outputs, since callbacks are separate isolates. Fine as it is; noted for the docs.

## Callback rules

What the migration would declare if jssg grows callback rules, so the models could follow values instead of matching shapes:

- `push(to, onComplete, onAbort)`: `onComplete(route)`, `onAbort(error)`; the rewrite calls `onComplete(router.currentRoute.value)` and `onAbort(failure)`. With a rule, a function passed through a variable could be rewritten too (today only names and inline functions are).
- `router.push(...).then((route) => ...)`: the promise's value is a Route in Vue Router 3 and `NavigationFailure | undefined` in Vue Router 4; a rule on the promise would find reads of it through helpers, not only an inline `.then`.
- `scrollBehavior(to, from, savedPosition)`: `savedPosition` is `{ x, y }`; a rule would rename its reads in helpers the function calls, and return values built elsewhere.
- `beforeRouteEnter`'s `next(vm => ...)`, guards' `to`/`from`, and `props(route)`: Routes whose `params` are decoded in Vue Router 4, so `decodeURIComponent(to.params.x)` could be found in helpers they call.

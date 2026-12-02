# @codemod-models/vue-router-4

A Vue Router 4 model for jssg: routers (`createRouter({ history, routes })`) and their histories, `app.use(router)`, route records, router calls and properties, global, per-route and in-component guards (options and composables), `useRouter`/`useRoute`/`useLink`, `$router`/`$route` reads in scripts and templates, and `<RouterLink>`/`<RouterView>` with their props and slots, read as static data from `.vue`, `.js` and `.ts` files, plus write helpers that emit Vue Router 4 code. It knows only Vue Router 4 and recognizes it only through import bindings (named, aliased, namespace, `require()`), `this.$router`/`this.$route`, `$router`/`$route` in templates, and the parameters of guards it found.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { vueRouter } from "@codemod-models/vue-router-4";

await step("Wait for the router before mounting", forEachFile({ include: "src/main.{js,ts}" }, (file) => {
  const root = parse(file).root();
  const { findInstalls, replaceWithIsReady } = vueRouter(); // throws unless the file's package is on vue-router 4.x
  // ...
}));
```

`vueRouter({ checkVersion?: boolean })` checks that the nearest package.json declaring `vue-router` is on 4.x (the lockfile's version first, then the range). `checkVersion: false` skips the check, and any other option throws. Parse `.vue` files as `html`. Every record is `{ node, ...fields }` with `file` and `line`.

## Reading

| Area | Helpers |
| --- | --- |
| Names | `apiOf(node)` (`createRouter`, `RouteRecordRaw`, `useRoute`), `isRouter`, `routerVia` (`instance`, `this.$router`, `template`, `useRouter`, `import`), `isRoute`, `routeVia` (`this.$route`, `template`, `useRoute`, `guard`, `currentRoute` through `.value`, `watcher`) |
| Routers | `findRouters` (history kind and base, options, `routesNode`, `sensitiveNode`, `strictNode`, `scrollBehaviorNode`, `parseQueryNode`, `stringifyQueryNode`, link class nodes, binding, exported), `isRouterCreation`, `findHistories` / `historyOf` (`web`, `hash`, `memory`, with base), `findInstalls` (`app.use(router)`) |
| Route records | `findRouteRecords` (sources `router`, `children`, `addRoute`, `typed` (`RouteRecordRaw`), `export`; path, name, component, `lazyImport`, redirect, `sensitiveNode`, `strictNode`, `isCatchAll` (`:name(.*)`), `params`, parent), `routeRecordOf`, `isRouteShaped` |
| Router API | `findRouterCalls` (kinds `navigation`, `resolution`, `routes` (`addRoute`, `removeRoute`, `hasRoute`, `getRoutes`, `clearRoutes`), `guard`, `hook`), `findRouterProperties` (`currentRoute`, `options`, `listening`, with `written`) |
| Guards and hooks | `findGlobalGuards`, `findHooks` (`isReady`, `onError`), `findComponentGuards` (options, and `onBeforeRouteLeave`/`onBeforeRouteUpdate`), `findRouteGuards` (`beforeEnter`), `findComposables` (`useRouter`, `useRoute`, `useLink`, with their bindings) |
| Route reads | `findRouteReads` (`params`, `query`, `hash`, `path`, `fullPath`, `name`, `meta`, `matched`, `redirectedFrom`, with the key and `via`) |
| Template | `findRouterLinks` (props `to`, `replace`, `custom`, `active-class`, `exact-active-class`, `aria-current-value`, `view-transition`; slot, anchor), `findRouterViews` (name, `routeNode`, slot, wrappers, content) |

## Writing

Script helpers return `Edit`s on the node's own tree: for a `.js`/`.ts` file, commit them as they are; for a `.vue` block, turn `{ node, edit }` pairs into file edits with `liftEdits`. Template helpers return `Splice`s on the `.vue` file's text; `spliceEdits(root, splices)` (or `liftEdits(pairs, splices)`) makes them edits. Nothing commits.

| Helper | Writes |
| --- | --- |
| `importApi(node, name)` | `import { name } from "vue-router"` in the node's file: `{ name, edits }` with the local name to use |
| `buildHistory(node, kind, base?)` | `createWebHistory(base)`, `createWebHashHistory(base)` or `createMemoryHistory(base)`, with its import: `{ code, edits }` |
| `replaceWithCreateRouter(node, options)` | `createRouter(options)` in place of `node`, with the import |
| `addOption(object, key, value)` / `replaceOption(entry, key, value)` | `key: value` first in an object literal / in place of an entry |
| `replaceWithIsReady(node, router, whenReady?, whenFailed?)` | `router.isReady().then(whenReady).catch(whenFailed)` |
| `replaceWithAddRouteLoop(node, router, routes)` | `routes.forEach((route) => router.addRoute(route))` |
| `matchedComponents(router, location?)` | `router.currentRoute.value.matched.flatMap(...)` or `router.resolve(location).matched.flatMap(...)`, as a `code()` value |
| `readRefValue(member)` | `router.currentRoute` → `router.currentRoute.value` |
| `catchAllPath(prefix?, name?, repeatable?)` | `/:pathMatch(.*)*` |
| `renderLinkAs(link.element, { as, attrs, removeAttrs, linkAttrs, events, classes, anchor })` | `<RouterLink custom v-slot="{ href, navigate, isActive, isExactActive }">` around the element, with `@click="navigate"`, `@keypress.enter` and `role="link"` off an `<a>`, and the active classes |
| `slotRouterView(view.element, wrappers?, keep?)` | `<RouterView v-slot="{ Component }">` around the wrappers, with `<component :is="Component">` taking the view's other attributes and content |

`importApi`, `buildHistory` and `replaceWithCreateRouter` go through `ensureImport`, which remembers the names it added to a file: ask for each name once per file (keep the local name it returned), or a second ask imports it again under a fresh alias (`createRouter2`).

## Examples

```js
// replaceWithCreateRouter(call, call.field("arguments").child(1))
export default make({ routes: [] });
// →
import { createRouter } from "vue-router";
export default createRouter({ routes: [] });

// const h = buildHistory(object, "web", '"/app/"'); [...h.edits, addOption(object, "history", h.code)]
export const options = { routes: [] };
// →
export const options = { history: createWebHistory("/app/"), routes: [] };
```

```vue
<!-- renderLinkAs(link.element, { as: "li", attrs: ['class="item"'], removeAttrs: [classAttr], classes: { active: "on", exactActive: null } }) -->
<RouterLink to="/a" class="item">A</RouterLink>
<!-- → -->
<RouterLink to="/a" custom v-slot="{ navigate, isActive }"><li class="item" :class="{ on: isActive }" @click="navigate" @keypress.enter="navigate" role="link">A</li></RouterLink>

<!-- const [view] = findRouterViews(root); slotRouterView(view.element, view.wrappers) -->
<transition name="fade"><keep-alive><RouterView :key="$route.fullPath" /></keep-alive></transition>
<!-- → -->
<RouterView v-slot="{ Component }"><transition name="fade"><keep-alive><component :is="Component" :key="$route.fullPath" /></keep-alive></transition></RouterView>
```

## Tests

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
```

What jssg lacked and how the model works around it is in [GAPS.md](GAPS.md).

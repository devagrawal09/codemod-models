# @codemod-models/vue-router-3-to-4

A jssg codemod package that moves an app from Vue Router 3 to Vue Router 4, plus the migrate helpers it is built from, so other workflows can compose them. It reads Vue Router 3 code with [`@codemod-models/vue-router-3`](../3) (through import bindings, `$router`/`$route` and guard parameters) and writes Vue Router 4 code with [`@codemod-models/vue-router-4`](../4)'s write helpers, in `.vue`, `.js` and `.ts` files. It covers the breaking changes in the official migration guide (router.vuejs.org/guide/migration): what can be rewritten safely is rewritten, and the rest is listed for a person, file by file.

```sh
codemod workflow run -w path/to/vue-router-3-to-4 --target path/to/app
```

`workflow.ts` finds every package whose vue-router is 3.x (installed version first, then the range), then:

1. **Read the routers' link classes:** `linkActiveClass`/`linkExactActiveClass`, so a `<router-link tag>` rendered by hand keeps them.
2. **Rewrite Vue Router 3 code:** runs `migrate` on that package's `.vue`, `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts` and `.cts` files (skipping `node_modules`, `dist`, `build`, `.nuxt`, and files of a nested package on another major).
3. **Bump vue-router to ^4.0.0** in those packages.

It returns `{ packages, leftForYou }`, where `leftForYou` lists what a person still has to do, as `file:line: api: reason`. The root `new Vue({ router })` stays as it is: the Vue 2 → 3 migration turns it into `createApp(App).use(router)`, and Vue Router 4 needs Vue 3 to run.

```js
// Before (Vue Router 3)
import Vue from "vue";
import VueRouter from "vue-router";
Vue.use(VueRouter);
const router = new VueRouter({
  mode: "history",
  base: process.env.BASE_URL,
  scrollBehavior: (to, from, saved) => saved || { x: 0, y: 0 },
  routes: [
    { path: "/user/:id", component: User, caseSensitive: true },
    { path: "*", component: NotFound },
  ],
});
router.onReady(() => app.$mount("#app"));

// After (Vue Router 4)
import { createRouter, createWebHistory } from "vue-router";
const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  scrollBehavior: (to, from, saved) => saved || { left: 0, top: 0 },
  routes: [
    { path: "/user/:id", component: User, sensitive: true },
    { path: "/:pathMatch(.*)*", component: NotFound },
  ],
});
router.isReady().then(() => app.$mount("#app"));
```

```vue
<!-- Before -->
<router-link to="/" tag="li" active-class="on" exact>Home</router-link>
<router-link to="edit" append>Edit</router-link>
<transition name="fade"><keep-alive><router-view :key="$route.fullPath" /></keep-alive></transition>

<!-- After -->
<router-link to="/" custom v-slot="{ navigate, isExactActive }"><li :class="{ on: isExactActive, 'router-link-exact-active': isExactActive }" @click="navigate" @keypress.enter="navigate" role="link">Home</li></router-link>
<router-link :to="$route.path.replace(/\/$/, '') + '/edit'">Edit</router-link>
<router-view v-slot="{ Component }">
  <transition name="fade"><keep-alive><component :is="Component" :key="$route.fullPath" /></keep-alive></transition>
</router-view>
```

## Helpers

```ts
import { describe, migrate } from "@codemod-models/vue-router-3-to-4";

const { changes, leftForYou } = migrate(root, { linkActiveClass: "on" });
commitChanges(changes);
return leftForYou.map(describe); // ["src/main.js:9: router.app: Vue Router 4 has no router.app; ..."]
```

Every helper returns `CommitChange[]` for `root`'s file and never commits. Call `migrate` once per file: it makes the edits in stages on the file's text (scripts and template expressions, then template elements, then imports) and returns them as one set, so edits from different stages never overlap.

| Helper | Does |
| --- | --- |
| `migrate(root, options?)` | All of the below: `{ changes, leftForYou }` |
| `migrateFile(root, options?)` / `findManualSteps(root, options?)` | `migrate(root).changes` / `migrate(root).leftForYou` |
| `migrateRouters(root)` | `new VueRouter({ mode, base })` → `createRouter({ history })` (`history` → `createWebHistory(base)`, `hash` or none → `createWebHashHistory()`, `abstract` → `createMemoryHistory(base)`, a mode from a variable → a conditional); adds `routes: []` when missing; drops `fallback`; `Vue.use(VueRouter)` goes; `scrollBehavior`'s `{ x, y }` → `{ left, top }`, `selector` → `el`, `offset` flattened, `savedPosition.x` → `.left`; a custom `stringifyQuery` loses its leading `?` |
| `migrateRouteRecords(root)` | `*` → `/:pathMatch(.*)*`, a trailing `*` and unnamed groups → `:pathMatch(...)`; `caseSensitive` → `sensitive`; `pathToRegexpOptions`' `sensitive`, `strict` and `end` move onto the record |
| `migrateRouterApis(root)` | `onReady(cb, err)` → `isReady().then(cb).catch(err)`; `addRoutes(r)` → `r.forEach((route) => router.addRoute(route))`; `match` → `resolve`; `getMatchedComponents(to?)` → `matched.flatMap(...)`; `resolve(...).route`/`.resolved`/`.location` → `resolve(...)`; `push(to, onComplete, onAbort)` → `push(to).then(...)`; `currentRoute` → `currentRoute.value` (in scripts and templates); `VueRouter.START_LOCATION`, `isNavigationFailure`, `NavigationFailureType` → named imports |
| `migrateTemplates(root, options?)` | `<router-link>`: `exact` + `active-class` → `exact-active-class`, `exact`/`exact-path` alone go, `append` → `:to` built from `$route.path`, `tag`/`event` → `custom` + `v-slot` with the element (`.native` listeners and classes moved, an inner `<a>` gets the `href`), a scoped slot gets `custom`; `<router-view>` inside `<transition>`/`<keep-alive>`, or with content → `v-slot="{ Component }"` and `<component :is>` |
| `migrateImports(root)` | The default import goes (or `VueRouter, ` before named imports); `RouteConfig` → `RouteRecordRaw`, `Route` → `RouteLocationNormalized`, `Location` → `RouteLocation`, `RawLocation` → `RouteLocationRaw`, `RedirectOption` → `RouteRecordRedirectOption`, `RouteRecord` → `RouteRecordNormalized`, the router class as a type → `Router`; `vue-router/composables` → `vue-router`; Vue's import when only `Vue.use` used it. Run it after the others have committed |
| `migratePath(path, isChild)` | One path's new text, or null when it can't be rewritten |
| `describe(step)` | `file:line: api: reason` |

### Options

| Option | Default | |
| --- | --- | --- |
| `linkActiveClass` | `"router-link-active"` | The class a `<router-link tag>` rendered by hand gets while active (the router's `linkActiveClass`) |
| `linkExactActiveClass` | `"router-link-exact-active"` | The same while exactly active |

The helpers read with `vueRouter({ checkVersion: false })` from both models: package.json may already declare vue-router 4 when they run.

## Limits

`leftForYou` lists:

- `router.app`, `router.mode`, `router.history`, `router.options.mode`/`.base`, writes to `currentRoute`, `VueRouter.prototype` patches, other statics, and a default import still used once the rest is migrated.
- A `mode` that isn't a Vue Router 3 mode or is computed, options that aren't an object literal, and spread options (the router gets `createWebHashHistory()`; check the spread).
- A `scrollBehavior` that isn't a function in the file, and offsets mixed with `x`/`y`; a `stringifyQuery` that isn't a pair.
- Paths with several wildcards or unnamed groups, `pathToRegexpOptions` beyond `sensitive`/`strict`/`end`, redirects that read the current route's params, and relative redirects in empty-path children.
- `match` with `redirectedFrom`, `resolve(to, current, append)`, a `resolve()` result read for other fields, push/replace callbacks that aren't names or functions, and `push(...).then((route) => ...)` (Vue Router 4 resolves with a failure, not the route).
- `NavigationFailureType.redirected`, guards in mixins (Vue Router 4 ignores them), `route.matched[i].parent`, `decodeURIComponent` on `$route.params`/`query`/`hash` (now decoded already), and writes to `history.state`.
- `<router-link>` with a bound `tag`, `exact` or `event`, `append` with a bound `to`, `exact` beside a bound `active-class`, and `<router-view>` with `v-for`.

Not rewritten, and not listed: `new Vue({ router })` (the Vue migration's job), `router.push()` no longer rejecting on aborted or duplicated navigations (a `.catch(() => {})` added for that can go), all navigations being asynchronous (code that reads `$route` right after `push`), `<transition>` on the first render, and `$route.params` being strings only. Check these with your tests.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
codemod workflow validate -w workflow.ts
```

What jssg lacked and how the migration works around it is in [GAPS.md](GAPS.md).

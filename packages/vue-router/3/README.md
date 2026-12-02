# @codemod-models/vue-router-3

A Vue Router 3 model for jssg: routers (`new VueRouter({...})`), `Vue.use(VueRouter)`, route records (wherever they are declared), router calls and properties, the router class's statics, global, per-route and in-component guards, `$router`/`$route` reads in scripts and templates, and `<router-link>`/`<router-view>` with their props, read as static data from `.vue`, `.js` and `.ts` files. It knows only Vue Router 3, and recognizes it only through import bindings (default, aliased, `require()`, `vue-router/composables`), `this.$router`/`this.$route`, `$router`/`$route` in templates, and the parameters of guards it found.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { vueRouter } from "@codemod-models/vue-router-3";

const pushes = await step("Find navigations", forEachFile({ include: "src/**/*.{vue,js,ts}" }, (file) => {
  const root = parse(file, { language: file.path.endsWith(".vue") ? "html" : undefined }).root();
  const { findRouterCalls } = vueRouter(); // throws unless the file's package is on vue-router 3.x
  return findRouterCalls(root)
    .filter((c) => c.kind === "navigation")
    .map((c) => `${c.file}:${c.line}: ${c.method} on ${c.receiver}`);
}));
```

`vueRouter({ checkVersion?: boolean })` checks that the nearest package.json declaring `vue-router` is on 3.x (the lockfile's version first, then the range). `checkVersion: false` skips the check, and any other option throws. Parse `.vue` files as `html`: the helpers read the `<script>`, `<script setup>` and `<template>` blocks themselves. Every record is `{ node, ...fields }` with `file` and `line`, so `${r.file}:${r.line}` points at it.

## API

| Area | Helpers |
| --- | --- |
| Names | `apiOf(node)` (`VueRouter`, `VueRouter.START_LOCATION`, `RouteConfig`, `useRoute`), `isRouter(expr)`, `routerVia(expr)` (`instance`, `this.$router`, `template`, `useRouter`, `import`), `isRoute(expr)`, `routeVia(expr)` (`this.$route`, `template`, `useRoute`, `guard`, `currentRoute`, `watcher`) |
| Routers | `findRouters` (mode, base, options, `routesNode`, `fallbackNode`, `scrollBehaviorNode`, `parseQueryNode`, `stringifyQueryNode`, link class nodes, binding, exported, `hasSpread`), `isRouterConstruction`, `findInstalls` (`Vue.use(VueRouter)`, with its statement) |
| Route records | `findRouteRecords` (source `router`, `children`, `addRoute`, `addRoutes`, `typed`, `export`; path, name, component, `lazyImport`, redirect, and the `alias`, `meta`, `props` and `beforeEnter` nodes, `caseSensitiveNode`, `pathToRegexpOptionsNode`, `isCatchAll`, `unnamedParams`, `keys`, parent), `routeRecordOf(object)`, `isRouteShaped(object)` |
| Router API | `findRouterCalls` (kinds `navigation`, `resolution`, `routes`, `guard`, `hook`; receiver, args), `findRouterProperties` (`currentRoute`, `app`, `apps`, `mode`, `options`, `history`, `fallback`, with `written`), `findStaticUses` (`VueRouter.START_LOCATION`, `isNavigationFailure`, `NavigationFailureType`, `prototype`, `version`) |
| Guards | `findGlobalGuards` (`beforeEach`, `beforeResolve`, `afterEach`, with `usesNext`), `findHooks` (`onReady` with both callbacks, `onError`), `findComponentGuards` (`beforeRouteEnter/Update/Leave`, `inMixin`; `onBeforeRouteLeave/Update` from `vue-router/composables`), `findRouteGuards` (`beforeEnter` on records) |
| Route reads | `findRouteReads` (`params`, `query`, `hash`, `path`, `fullPath`, `name`, `meta`, `matched`, `redirectedFrom`, with the key read and `via`, in scripts and templates) |
| Template | `findRouterLinks` (props `to`, `replace`, `append`, `tag`, `active-class`, `exact`, `exact-path`, `exact-active-class`, `event`, `aria-current-value`, `custom`, static or bound, kebab or camel; `to`, scoped `slot`, inner `anchor`, children), `findRouterViews` (name, slot, `wrappers`: the `<transition>`/`<keep-alive>` holding only the view, nearest first; `hasContent`, directives) |
| .vue edits | `liftEdits` (edits on a block's nodes, with template splices, as file edits), `spliceEdits`, `rewriteEdits` (a file's new text as edits), `scriptRoots`, `sfcOf` |

`ROUTER_OPTIONS`, `NAVIGATION_METHODS`, `ROUTER_PROPERTIES`, `ROUTE_PROPERTIES`, `COMPONENT_GUARDS` and `LINK_PROPS` list the names the helpers know.

## Examples

```js
import Vue from "vue";
import VueRouter from "vue-router";
Vue.use(VueRouter);
const routes = [
  { path: "/", name: "home", component: () => import("./views/Home.vue") },
  { path: "/user/:id", component: User, children: [{ path: "posts", component: Posts }] },
  { path: "*", redirect: "/" },
];
const router = new VueRouter({ mode: "history", base: "/app/", routes, linkActiveClass: "on" });
router.onReady(start, fail);
export default router;
```

```ts
findRouters(root)[0];         // { mode: "history", base: "/app/", options: ["mode", "base", "routes", "linkActiveClass"], exported: true, ... }
findInstalls(root)[0];        // { receiverNode: Vue, statementNode: Vue.use(VueRouter);, ... }
findRouteRecords(root).map((r) => [r.path, r.source, r.lazyImport, r.isCatchAll]);
// [["/", "router", "./views/Home.vue", false], ["/user/:id", "router", null, false], ["posts", "children", null, false], ["*", "router", null, true]]
findHooks(root)[0];           // { kind: "onReady", callbackNode: start, errorCallbackNode: fail, ... }
```

```vue
<template>
  <router-link :to="{ name: 'home' }" tag="li" active-class="on" exact>Home</router-link>
  <transition name="fade"><keep-alive><router-view :key="$route.fullPath" /></keep-alive></transition>
</template>
<script>
export default { beforeRouteEnter(to, from, next) { load(to.params.slug); next(); } };
</script>
```

```ts
findRouterLinks(root)[0].props.tag.value;          // "li"
findRouterViews(root)[0].wrappers.map((w) => w.tag); // ["keep-alive", "transition"]
findComponentGuards(root)[0].kind;                  // "beforeRouteEnter"
findRouteReads(root).map((r) => r.property + (r.key ? "." + r.key : "") + " via " + r.via);
// ["params.slug via guard", "fullPath via template"]
```

## Tests

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
```

What jssg lacked and how the model works around it is in [GAPS.md](GAPS.md).

import { test } from "node:test";
import assert from "node:assert/strict";

import { leftFor, migrated } from "./harness.ts";

const IMPORT = `import VueRouter from "vue-router";\n`;

// [rule, before, after]: one router file, with the class's import.
const routers: [string, string, string][] = [
  [
    "mode: 'history' becomes createWebHistory(), base its argument",
    `export default new VueRouter({ mode: "history", base: "/app/", routes: [] });\n`,
    `import { createRouter, createWebHistory } from "vue-router";\nexport default createRouter({ history: createWebHistory("/app/"), routes: [] });\n`,
  ],
  [
    "mode: 'hash' becomes createWebHashHistory(), with no base",
    `export default new VueRouter({ mode: "hash", base: "/app/", routes: [] });\n`,
    `import { createRouter, createWebHashHistory } from "vue-router";\nexport default createRouter({ history: createWebHashHistory(), routes: [] });\n`,
  ],
  [
    "mode: 'abstract' becomes createMemoryHistory()",
    `export default new VueRouter({ mode: "abstract", routes: [] });\n`,
    `import { createRouter, createMemoryHistory } from "vue-router";\nexport default createRouter({ history: createMemoryHistory(), routes: [] });\n`,
  ],
  [
    "no mode is Vue Router 3's hash mode",
    `export default new VueRouter({ routes: [] });\n`,
    `import { createRouter, createWebHashHistory } from "vue-router";\nexport default createRouter({ history: createWebHashHistory(), routes: [] });\n`,
  ],
  [
    "a mode from a variable picks the history at run time",
    `export default new VueRouter({ mode: MODE, routes: [] });\n`,
    `import { createRouter, createWebHistory, createMemoryHistory, createWebHashHistory } from "vue-router";\nexport default createRouter({ history: MODE === "history" ? createWebHistory() : MODE === "abstract" ? createMemoryHistory() : createWebHashHistory(), routes: [] });\n`,
  ],
  [
    "no options at all gets the hash history and the routes it needs",
    `export default new VueRouter();\n`,
    `import { createRouter, createWebHashHistory } from "vue-router";\nexport default createRouter({ history: createWebHashHistory(), routes: [] });\n`,
  ],
  [
    "routes is added when missing",
    `export default new VueRouter({ mode: "history" });\n`,
    `import { createRouter, createWebHistory } from "vue-router";\nexport default createRouter({ history: createWebHistory(), routes: [] });\n`,
  ],
  [
    "fallback goes",
    `export default new VueRouter({ mode: "history", fallback: false, routes: [] });\n`,
    `import { createRouter, createWebHistory } from "vue-router";\nexport default createRouter({ history: createWebHistory(), routes: [] });\n`,
  ],
  [
    "two routers in a file share one import of each function",
    `export const a = new VueRouter({ routes: [] });\nexport const b = new VueRouter({ routes: [] });\n`,
    `import { createRouter, createWebHashHistory } from "vue-router";\nexport const a = createRouter({ history: createWebHashHistory(), routes: [] });\nexport const b = createRouter({ history: createWebHashHistory(), routes: [] });\n`,
  ],
  [
    "a custom stringifyQuery has the ? Vue Router 4 adds taken off",
    `export default new VueRouter({ routes: [], stringifyQuery: qs.stringify });\n`,
    `import { createRouter, createWebHashHistory } from "vue-router";\nexport default createRouter({ history: createWebHashHistory(), routes: [], stringifyQuery: (query) => (qs.stringify)(query).replace(/^\\?/, "") });\n`,
  ],
];

for (const [rule, before, after] of routers) {
  test(rule, async () => {
    assert.equal(await migrated("src/router.js", IMPORT + before), after);
  });
}

test("Vue.use(VueRouter) goes, with Vue's import when nothing else uses it", async () => {
  const out = await migrated("src/router.js", `import Vue from "vue";\n${IMPORT}Vue.use(VueRouter);\nexport default new VueRouter({ routes: [] });\n`);
  assert.equal(out, `import { createRouter, createWebHashHistory } from "vue-router";\nexport default createRouter({ history: createWebHashHistory(), routes: [] });\n`);
});

test("Vue's import stays when the file still uses Vue", async () => {
  const out = await migrated("src/main.js", `import Vue from "vue";\n${IMPORT}Vue.use(VueRouter);\nVue.config.productionTip = false;\n`);
  assert.equal(out, `import Vue from "vue";\nVue.config.productionTip = false;\n`);
});

test("scrollBehavior returns left/top and el, and reads savedPosition.left/top", async () => {
  const out = await migrated(
    "src/router.js",
    `${IMPORT}export default new VueRouter({
  routes: [],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return { x: savedPosition.x, y: savedPosition.y };
    if (to.hash) return { selector: to.hash, offset: { x: 0, y: 10 }, behavior: "smooth" };
    return { x: 0, y: 0 };
  },
});
`,
  );
  assert.match(out, /return \{ left: savedPosition\.left, top: savedPosition\.top \};/);
  assert.match(out, /return \{ el: to\.hash, left: 0, top: 10, behavior: "smooth" \};/);
  assert.match(out, /return \{ left: 0, top: 0 \};/);
});

// [rule, path, after]
const paths: [string, string, string][] = [
  ["a * path becomes a repeatable pathMatch param", "*", "/:pathMatch(.*)*"],
  ["a trailing * inside a path becomes a pathMatch param", "/user-*", "/user-:pathMatch(.*)"],
  ["an unnamed group becomes a named pathMatch param", "/files/(.*)", "/files/:pathMatch(.*)"],
  ["a named param keeps its own pattern", "/user/:id(\\\\d+)", "/user/:id(\\\\d+)"],
];

for (const [rule, path, after] of paths) {
  test(rule, async () => {
    const out = await migrated("src/routes.js", `export default [{ path: "${path}", component: A }];\n`);
    assert.equal(out, `export default [{ path: "${after}", component: A }];\n`);
  });
}

test("caseSensitive becomes sensitive", async () => {
  const out = await migrated("src/routes.js", `export default [{ path: "/a", component: A, caseSensitive: true }];\n`);
  assert.equal(out, `export default [{ path: "/a", component: A, sensitive: true }];\n`);
});

test("pathToRegexpOptions' sensitive, strict and end move onto the record", async () => {
  const out = await migrated("src/routes.js", `export default [{ path: "/a", component: A, pathToRegexpOptions: { strict: true, end: false } }];\n`);
  assert.equal(out, `export default [{ path: "/a", component: A, strict: true, end: false }];\n`);
});

const ROUTER = `import router from "./router";\n`;

// [rule, before, after]: calls on a router imported from the file that makes it.
const calls: [string, string, string][] = [
  ["onReady becomes isReady().then().catch()", `router.onReady(start, fail);\n`, `router.isReady().then(start).catch(fail);\n`],
  ["addRoutes becomes an addRoute loop", `router.addRoutes(extra);\n`, `extra.forEach((route) => router.addRoute(route));\n`],
  ["match becomes resolve", `const r = router.match("/a");\n`, `const r = router.resolve("/a");\n`],
  [
    "getMatchedComponents() reads the current route's matched records",
    `const c = router.getMatchedComponents();\n`,
    `const c = router.currentRoute.value.matched.flatMap((record) => Object.values(record.components ?? {}));\n`,
  ],
  [
    "getMatchedComponents(to) resolves the location first",
    `const c = router.getMatchedComponents(to);\n`,
    `const c = router.resolve(to).matched.flatMap((record) => Object.values(record.components ?? {}));\n`,
  ],
  ["resolve().route is the resolved location itself", `const r = router.resolve("/a").route;\n`, `const r = router.resolve("/a");\n`],
  ["currentRoute is read through .value", `const p = router.currentRoute.path;\n`, `const p = router.currentRoute.value.path;\n`],
  [
    "push's onComplete runs when the navigation didn't fail",
    `router.push("/a", done);\n`,
    `router.push("/a").then((failure) => { if (!failure) (done)(router.currentRoute.value); });\n`,
  ],
  [
    "push's onAbort runs on a failure and on an error",
    `router.push("/a", undefined, abort);\n`,
    `router.push("/a").then((failure) => { if (failure) (abort)(failure); }, abort);\n`,
  ],
];

for (const [rule, before, after] of calls) {
  test(rule, async () => {
    const out = await migrated("src/main.js", ROUTER + before, {});
    assert.equal(out, ROUTER + after);
  });
}

test("the router class's statics become named imports", async () => {
  const out = await migrated("src/a.js", `${IMPORT}if (VueRouter.isNavigationFailure(f, VueRouter.NavigationFailureType.aborted)) {}\n`);
  assert.equal(out, `import { isNavigationFailure, NavigationFailureType } from "vue-router";\nif (isNavigationFailure(f, NavigationFailureType.aborted)) {}\n`);
});

test("$router.onReady in a .vue script is rewritten too", async () => {
  const out = await migrated("src/A.vue", `<template><div /></template>\n<script>\nexport default { mounted() { this.$router.onReady(go); } };\n</script>\n`);
  assert.match(out, /this\.\$router\.isReady\(\)\.then\(go\);/);
});

test("$router.currentRoute in a template is read through .value", async () => {
  const out = await migrated("src/A.vue", `<template><p>{{ $router.currentRoute.path }}</p></template>\n`);
  assert.equal(out, `<template><p>{{ $router.currentRoute.value.path }}</p></template>\n`);
});

// [rule, before, after]: imports and types.
const imports: [string, string, string, string][] = [
  ["Vue Router 3's type names become Vue Router 4's", "src/routes.ts", `import type { RouteConfig, Route } from "vue-router";\nexport const routes: RouteConfig[] = [];\nlet r: Route;\n`, `import type { RouteRecordRaw, RouteLocationNormalized } from "vue-router";\nexport const routes: RouteRecordRaw[] = [];\nlet r: RouteLocationNormalized;\n`],
  ["the router class as a type becomes Router", "src/a.ts", `import VueRouter from "vue-router";\nexport function use(router: VueRouter) {}\n`, `import type { Router } from "vue-router";\nexport function use(router: Router) {}\n`],
  ["vue-router/composables becomes vue-router", "src/a.js", `import { useRoute } from "vue-router/composables";\n`, `import { useRoute } from "vue-router";\n`],
];

for (const [rule, file, before, after] of imports) {
  test(rule, async () => {
    assert.equal(await migrated(file, before), after);
  });
}

// [rule, before, after]: a template's router-link and router-view.
const templates: [string, string, string][] = [
  ["exact with active-class becomes exact-active-class", `<router-link to="/" active-class="on" exact>Home</router-link>`, `<router-link to="/" exact-active-class="on">Home</router-link>`],
  ["exact alone goes", `<router-link to="/" exact>Home</router-link>`, `<router-link to="/">Home</router-link>`],
  ["append builds the path from $route.path", `<router-link to="edit" append>Edit</router-link>`, `<router-link :to="$route.path.replace(/\\/$/, '') + '/edit'">Edit</router-link>`],
  ["a scoped slot gets custom, as Vue Router 3 rendered only the slot", `<router-link to="/a" v-slot="{ navigate }"><b @click="navigate">A</b></router-link>`, `<router-link to="/a" v-slot="{ navigate }" custom><b @click="navigate">A</b></router-link>`],
  [
    "tag renders the element through custom and v-slot, with the active classes",
    `<router-link to="/a" tag="li">A</router-link>`,
    `<router-link to="/a" custom v-slot="{ navigate, isActive, isExactActive }"><li :class="{ 'router-link-active': isActive, 'router-link-exact-active': isExactActive }" @click="navigate" @keypress.enter="navigate" role="link">A</li></router-link>`,
  ],
  [
    "event names the events that navigate",
    `<router-link to="/a" event="dblclick">A</router-link>`,
    `<router-link to="/a" custom v-slot="{ href, navigate, isActive, isExactActive }"><a :class="{ 'router-link-active': isActive, 'router-link-exact-active': isExactActive }" :href="href" @dblclick="navigate">A</a></router-link>`,
  ],
];

for (const [rule, before, after] of templates) {
  test(rule, async () => {
    assert.equal(await migrated("src/A.vue", `<template>${before}</template>\n`), `<template>${after}</template>\n`);
  });
}

test("a router-view inside transition and keep-alive renders them in its slot", async () => {
  const out = await migrated(
    "src/App.vue",
    `<template>\n  <transition name="fade">\n    <keep-alive>\n      <router-view :key="$route.fullPath" />\n    </keep-alive>\n  </transition>\n</template>\n`,
  );
  assert.equal(
    out,
    `<template>\n  <router-view v-slot="{ Component }">\n    <transition name="fade">\n      <keep-alive>\n        <component :is="Component" :key="$route.fullPath" />\n      </keep-alive>\n    </transition>\n  </router-view>\n</template>\n`,
  );
});

test("the routers' link classes are kept on a link rendered by tag", async () => {
  const out = await migrated("src/A.vue", `<template><router-link to="/a" tag="li">A</router-link></template>\n`, { linkActiveClass: "on", linkExactActiveClass: "here" } as never);
  assert.match(out, /:class="\{ on: isActive, here: isExactActive \}"/);
});

// [what a person must do, file, source, expected line]
const left: [string, string, string, RegExp][] = [
  ["router.app is gone", "src/main.js", `${ROUTER}console.log(router.app);\n`, /^src\/main\.js:2: router\.app: Vue Router 4 has no router\.app/],
  ["router.mode is gone", "src/main.js", `${ROUTER}if (router.mode === "history") {}\n`, /^src\/main\.js:2: router\.mode:/],
  ["currentRoute can't be written", "src/main.js", `${ROUTER}router.currentRoute = null;\n`, /^src\/main\.js:2: router\.currentRoute: currentRoute is a read-only ref/],
  ["VueRouter.prototype patches the class", "src/main.js", `${IMPORT}VueRouter.prototype.push = push;\n`, /^src\/main\.js:2: VueRouter\.prototype:/],
  ["a still-used default import", "src/main.js", `${IMPORT}VueRouter.prototype.push = push;\n`, /^src\/main\.js:1: import VueRouter from "vue-router": Vue Router 4 has no default export/],
  ["NavigationFailureType.redirected isn't a failure", "src/a.js", `import { NavigationFailureType } from "vue-router";\nif (t === NavigationFailureType.redirected) {}\n`, /^src\/a\.js:2: NavigationFailureType\.redirected:/],
  ["a guard in a mixin is ignored", "src/a.js", `const m = { beforeRouteLeave(to, from, next) { next(); } };\nexport default { mixins: [m] };\n`, /^src\/a\.js:1: beforeRouteLeave in a mixin:/],
  ["decoding a param again", "src/a.js", `export default { computed: { q() { return decodeURIComponent(this.$route.params.q); } } };\n`, /^src\/a\.js:1: decodeURIComponent\(\$route\.params\):/],
  ["route.matched[i].parent", "src/a.js", `export default { computed: { p() { return this.$route.matched[1].parent; } } };\n`, /^src\/a\.js:1: route\.matched\[i\]\.parent:/],
  ["push(...).then(route)", "src/main.js", `${ROUTER}router.push("/a").then((route) => log(route.path));\n`, /^src\/main\.js:2: router\.push\(\)\.then\(route => \.\.\.\):/],
  ["a mode that isn't Vue Router 3's", "src/router.js", `${IMPORT}export default new VueRouter({ mode: "weird", routes: [] });\n`, /^src\/router\.js:2: mode: "weird": not a Vue Router 3 mode/],
  ["options that aren't an object", "src/router.js", `${IMPORT}export default new VueRouter(options);\n`, /^src\/router\.js:2: new VueRouter\(options\):/],
  ["a redirect that reads the current route's params", "src/routes.js", `export default [{ path: "/a/:id", redirect: "/b/:id" }];\n`, /^src\/routes\.js:1: redirect: "\/b\/:id":/],
  ["two wildcards in a path", "src/routes.js", `export default [{ path: "/a/*/b/*", component: A }];\n`, /^src\/routes\.js:1: path: "\/a\/\*\/b\/\*": more than one wildcard/],
  ["a bound tag", "src/A.vue", `<template>\n<router-link to="/a" :tag="t">A</router-link></template>\n`, /^src\/A\.vue:2: <router-link :tag>:/],
];

for (const [rule, file, source, expected] of left) {
  test(`left for a person: ${rule}`, async () => {
    const found = await leftFor(file, source);
    assert.ok(found.some((line) => expected.test(line)), found.join("\n"));
  });
}

test("a file with nothing of Vue Router's is left as it is", async () => {
  const source = `const router = { push() {} };\nrouter.push("/a", () => {});\n`;
  assert.equal(await migrated("src/a.js", source), source);
});

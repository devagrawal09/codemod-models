import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const ROUTER_FILE = `import VueRouter from "vue-router";\nconst router = new VueRouter({ routes: [] });\nexport default router;\n`;

const receivers: [string, Record<string, string>, string][] = [
  ["a router made in the file", { "src/router.js": `${ROUTER_FILE}router.push("/a");\n` }, "instance"],
  ["this.$router", { "src/a.js": `export default { methods: { go() { this.$router.push("/a"); } } };\n` }, "this.$router"],
  ["a router imported from the module that makes it", { "src/router.js": ROUTER_FILE, "src/main.js": `import router from "./router";\nrouter.push("/a");\n` }, "import"],
  ["useRouter() from vue-router/composables", { "src/a.js": `import { useRouter } from "vue-router/composables";\nconst r = useRouter();\nr.push("/a");\n` }, "useRouter"],
  ["$router in a template", { "src/A.vue": `<template><button @click="$router.push('/a')">a</button></template>\n` }, "template"],
  ["this.$router in a .vue script", { "src/A.vue": `<template><div/></template>\n<script>\nexport default { mounted() { this.$router.push("/a"); } };\n</script>\n` }, "this.$router"],
];

for (const [where, files, via] of receivers) {
  test(`a router call is found on ${where}`, async () => {
    const on = Object.keys(files).at(-1)!;
    const calls = await read(`return findRouterCalls(root).map((c) => c.method + " on " + c.receiver)`, files, { on });
    assert.deepEqual(calls, [`push on ${via}`]);
  });
}

test("a call on something that only shares a router's name is not a router call", async () => {
  const calls = await read(`return findRouterCalls(root).length`, { "src/a.js": `const router = { push() {} };\nrouter.push("/a");\n` });
  assert.equal(calls, 0);
});

test("router calls are grouped by kind", async () => {
  const kinds = await read(`return findRouterCalls(root).map((c) => c.method + ":" + c.kind)`, {
    "src/router.js": `${ROUTER_FILE}router.replace("/");\nrouter.match("/");\nrouter.addRoutes([]);\nrouter.beforeEach(() => {});\nrouter.onReady(() => {});\n`,
  });
  assert.deepEqual(kinds, ["replace:navigation", "match:resolution", "addRoutes:routes", "beforeEach:guard", "onReady:hook"]);
});

test("router properties are found, with whether they are written", async () => {
  const props = await read(`return findRouterProperties(root).map((p) => p.property + (p.written ? "=" : ""))`, {
    "src/router.js": `${ROUTER_FILE}const a = router.currentRoute.path;\nrouter.app = null;\nconsole.log(router.mode);\n`,
  });
  assert.deepEqual(props, ["currentRoute", "app=", "mode"]);
});

test("static members of the router class are found", async () => {
  const members = await read(`return findStaticUses(root).map((s) => s.member)`, {
    "src/a.js": `import VueRouter from "vue-router";\nconst { isNavigationFailure } = VueRouter;\nVueRouter.prototype.push = null;\nif (r === VueRouter.START_LOCATION) {}\n`,
  });
  assert.deepEqual(members, ["prototype", "START_LOCATION"]);
});

test("global guards say whether they take next", async () => {
  const guards = await read(`return findGlobalGuards(root).map((g) => g.kind + ":" + g.usesNext)`, {
    "src/router.js": `${ROUTER_FILE}router.beforeEach((to, from, next) => next());\nrouter.afterEach((to) => {});\n`,
  });
  assert.deepEqual(guards, ["beforeEach:true", "afterEach:false"]);
});

test("onReady's callbacks are read", async () => {
  const hooks = await read(`return findHooks(root).map((h) => [h.kind, h.callbackNode?.text(), h.errorCallbackNode?.text()])`, {
    "src/router.js": `${ROUTER_FILE}router.onReady(start, fail);\n`,
  });
  assert.deepEqual(hooks, [["onReady", "start", "fail"]]);
});

test("in-component guards are found, and marked in a mixin", async () => {
  const guards = await read(`return findComponentGuards(root).map((g) => g.kind + (g.inMixin ? " (mixin)" : ""))`, {
    "src/a.js": `const leaveGuard = { beforeRouteLeave(to, from, next) { next(); } };\nexport default { mixins: [leaveGuard], beforeRouteEnter(to, from, next) { next(); } };\n`,
  });
  assert.deepEqual(guards, ["beforeRouteLeave (mixin)", "beforeRouteEnter"]);
});

test("composable guards from vue-router/composables are in-component guards", async () => {
  const guards = await read(`return findComponentGuards(root).map((g) => g.kind)`, {
    "src/a.js": `import { onBeforeRouteLeave } from "vue-router/composables";\nonBeforeRouteLeave(() => true);\n`,
  });
  assert.deepEqual(guards, ["onBeforeRouteLeave"]);
});

const reads: [string, Record<string, string>, string][] = [
  ["this.$route", { "src/a.js": `export default { computed: { id() { return this.$route.params.id; } } };\n` }, "params.id via this.$route"],
  ["$route in a template", { "src/A.vue": `<template><p>{{ $route.query.q }}</p></template>\n` }, "query.q via template"],
  ["a guard's to", { "src/a.js": `export default { beforeRouteEnter(to, from, next) { load(to.params.slug); next(); } };\n` }, "params.slug via guard"],
  ["useRoute()", { "src/a.js": `import { useRoute } from "vue-router/composables";\nconst route = useRoute();\nconst h = route.hash;\n` }, "hash via useRoute"],
];

for (const [where, files, expected] of reads) {
  test(`a route read is found through ${where}`, async () => {
    const found = await read(`return findRouteReads(root).map((r) => r.property + (r.key ? "." + r.key : "") + " via " + r.via)`, files);
    assert.deepEqual(found, [expected]);
  });
}

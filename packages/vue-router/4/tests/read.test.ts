import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, read } from "./harness.ts";

const ROUTER = `import { createRouter, createWebHistory } from "vue-router";
const routes = [
  { path: "/", name: "home", component: () => import("./views/Home.vue") },
  { path: "/user/:id", component: User, children: [{ path: "posts", component: Posts }] },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];
export const router = createRouter({ history: createWebHistory("/app/"), routes, sensitive: true });
`;

test("a router reads its history, base and options", async () => {
  const routers = await read(`return findRouters(root).map((r) => [r.history?.kind, r.history?.base, r.options, r.exported])`, { "src/router.js": ROUTER });
  assert.deepEqual(routers, [["web", "/app/", ["history", "routes", "sensitive"], true]]);
});

const histories: [string, string][] = [
  ["createWebHistory()", "web"],
  ["createWebHashHistory()", "hash"],
  ["createMemoryHistory()", "memory"],
];
for (const [call, kind] of histories) {
  test(`${call} is a ${kind} history`, async () => {
    const found = await read(`return findHistories(root).map((h) => h.kind)`, {
      "src/h.js": `import { createWebHistory, createWebHashHistory, createMemoryHistory } from "vue-router";\nexport const h = ${call};\n`,
    });
    assert.deepEqual(found, [kind]);
  });
}

test("route records read params and catch-alls", async () => {
  const records = await read(`return findRouteRecords(root).map((r) => [r.path, r.params, r.isCatchAll, r.source])`, { "src/router.js": ROUTER });
  assert.deepEqual(records, [
    ["/", [], false, "router"],
    ["/user/:id", ["id"], false, "router"],
    ["posts", [], false, "children"],
    ["/:pathMatch(.*)*", ["pathMatch"], true, "router"],
  ]);
});

test("app.use(router) is an install", async () => {
  const installs = await read(`return findInstalls(root).map((i) => i.receiverNode.text())`, {
    "src/main.js": `import { createApp } from "vue";\nimport { createRouter, createWebHistory } from "vue-router";\nconst router = createRouter({ history: createWebHistory(), routes: [] });\ncreateApp(App).use(router).mount("#app");\n`,
  });
  assert.deepEqual(installs, ["createApp(App)"]);
});

test("router calls include isReady, removeRoute and hasRoute", async () => {
  const calls = await read(`return findRouterCalls(root).map((c) => c.method + ":" + c.kind)`, {
    "src/main.js": `import { useRouter } from "vue-router";\nconst router = useRouter();\nawait router.isReady();\nrouter.removeRoute("a");\nrouter.hasRoute("b");\n`,
  });
  assert.deepEqual(calls, ["isReady:hook", "removeRoute:routes", "hasRoute:routes"]);
});

test("router.currentRoute.value is a route", async () => {
  const reads = await read(`return findRouteReads(root).map((r) => r.property + " via " + r.via)`, {
    "src/a.js": `import { useRouter } from "vue-router";\nconst router = useRouter();\nconst q = router.currentRoute.value.query;\n`,
  });
  assert.deepEqual(reads, ["query via currentRoute"]);
});

test("composables are found with their bindings", async () => {
  const found = await read(`return findComposables(root).map((c) => c.api + ":" + c.bindingNode?.text())`, {
    "src/a.js": `import { useRoute as useR, useLink } from "vue-router";\nconst route = useR();\nconst link = useLink({ to: "/" });\n`,
  });
  assert.deepEqual(found, ["useRoute:route", "useLink:link"]);
});

test("onBeforeRouteLeave is an in-component guard", async () => {
  const guards = await read(`return findComponentGuards(root).map((g) => g.kind)`, {
    "src/a.js": `import { onBeforeRouteLeave } from "vue-router";\nonBeforeRouteLeave(() => true);\n`,
  });
  assert.deepEqual(guards, ["onBeforeRouteLeave"]);
});

test("a RouterLink's custom and slot are read", async () => {
  const links = await read(`return findRouterLinks(root).map((l) => [l.tag, l.custom, !!l.slot, Object.keys(l.props)])`, {
    "src/A.vue": `<template><RouterLink to="/a" custom v-slot="{ navigate }"><li @click="navigate">a</li></RouterLink></template>\n`,
  });
  assert.deepEqual(links, [["RouterLink", true, true, ["to", "custom"]]]);
});

test("a RouterView's route prop is read", async () => {
  const views = await read(`return findRouterViews(root).map((v) => v.routeNode?.text())`, {
    "src/A.vue": `<template><RouterView :route="previewRoute" /></template>\n`,
  });
  assert.deepEqual(views, ["previewRoute"]);
});

test("a file on vue-router 3 is refused", async () => {
  const message = await failure(`return findRouters(root)`, {
    "package.json": JSON.stringify({ dependencies: { "vue-router": "^3.6.5" } }),
    "src/router.js": ROUTER,
  }, { on: "src/router.js" });
  assert.match(message, /reads Vue Router 4, but package.json declares vue-router \^3.6.5/);
});

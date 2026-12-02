import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, read } from "./harness.ts";

const ROUTER = `import Vue from "vue";
import VueRouter from "vue-router";
Vue.use(VueRouter);
const routes = [
  { path: "/", name: "home", component: () => import("./views/Home.vue") },
  { path: "/user/:id", component: User, children: [{ path: "posts", component: Posts }] },
  { path: "*", redirect: "/" },
];
const router = new VueRouter({ mode: "history", base: "/app/", routes, linkActiveClass: "on" });
export default router;
`;

test("a router reads its mode, base, options and export through a const routes array", async () => {
  const routers = await read(
    `return findRouters(root).map((r) => ({ mode: r.mode, base: r.base, options: r.options, binding: r.bindingNode?.text(), exported: r.exported }))`,
    { "src/router.js": ROUTER },
  );
  assert.deepEqual(routers, [{ mode: "history", base: "/app/", options: ["mode", "base", "routes", "linkActiveClass"], binding: "router", exported: true }]);
});

test("routers are recognized through the import binding, not the name", async () => {
  const count = await read(`return findRouters(root).length`, {
    "src/router.js": `import Router from "vue-router";\nconst a = new Router({});\nclass VueRouter {}\nconst b = new VueRouter();\n`,
  });
  assert.equal(count, 1);
});

test("Vue.use(VueRouter) is an install, with its statement", async () => {
  const installs = await read(`return findInstalls(root).map((i) => [i.receiverNode.text(), i.statementNode?.text()])`, { "src/router.js": ROUTER });
  assert.deepEqual(installs, [["Vue", "Vue.use(VueRouter);"]]);
});

test("route records include children and lazy components", async () => {
  const records = await read(
    `return findRouteRecords(root).map((r) => [r.path, r.name, r.lazyImport, r.source, r.isCatchAll])`,
    { "src/router.js": ROUTER },
  );
  assert.deepEqual(records, [
    ["/", "home", "./views/Home.vue", "router", false],
    ["/user/:id", null, null, "router", false],
    ["posts", null, null, "children", false],
    ["*", null, null, "router", true],
  ]);
});

const sources: [string, string, string][] = [
  ["addRoutes", `import R from "vue-router";\nconst router = new R({});\nrouter.addRoutes([{ path: "/a", component: A }]);\n`, "addRoutes"],
  ["addRoute with a parent", `import R from "vue-router";\nconst router = new R({});\nrouter.addRoute("parent", { path: "a", component: A });\n`, "addRoute"],
  ["a RouteConfig[] annotation", `import type { RouteConfig } from "vue-router";\nexport const routes: RouteConfig[] = [{ path: "/a", component: A }];\n`, "typed"],
  ["an exported array of route-shaped objects", `export default [{ path: "/a", component: A }, { path: "/b", redirect: "/a" }];\n`, "export"],
];

for (const [where, source, expected] of sources) {
  test(`route records are found in ${where}`, async () => {
    const found = (await read(`return findRouteRecords(root).map((r) => r.source)`, { [where.includes("RouteConfig") ? "src/routes.ts" : "src/routes.js"]: source })) as string[];
    assert.equal(found[0], expected);
  });
}

test("unnamed regexp groups are counted, a param's own pattern isn't", async () => {
  const counts = await read(`return findRouteRecords(root).map((r) => r.unnamedParams)`, {
    "src/routes.js": `export default [{ path: "/a/(.*)", component: A }, { path: "/b/:id(\\\\d+)", component: B }];\n`,
  });
  assert.deepEqual(counts, [1, 0]);
});

test("a file on vue-router 4 is refused, naming the option that skips the check", async () => {
  const message = await failure(`return findRouters(root)`, {
    "package.json": JSON.stringify({ dependencies: { "vue-router": "^4.2.0" } }),
    "src/router.js": ROUTER,
  }, { on: "src/router.js", options: "{}" });
  assert.match(message, /reads Vue Router 3, but package.json declares vue-router \^4.2.0; pass vueRouter\(\{ checkVersion: false \}\)/);
});

test("checkVersion: false reads a file on any version", async () => {
  const count = await read(`return findRouters(root).length`, {
    "package.json": JSON.stringify({ dependencies: { "vue-router": "^4.2.0" } }),
    "src/router.js": ROUTER,
  }, { on: "src/router.js", options: "{ checkVersion: false }" });
  assert.equal(count, 1);
});

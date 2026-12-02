import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { runWorkflow } from "codemod/testing";

import { VUE_ROUTER_3 } from "./harness.ts";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

const target = {
  "package.json": VUE_ROUTER_3,
  "src/router.js": `import Vue from "vue";
import VueRouter from "vue-router";
Vue.use(VueRouter);
export default new VueRouter({
  mode: "history",
  linkActiveClass: "on",
  routes: [{ path: "*", component: NotFound }],
});
`,
  "src/main.js": `import router from "./router";
router.onReady(() => {});
console.log(router.app);
`,
  "src/Nav.vue": `<template><router-link to="/" tag="li">Home</router-link></template>\n`,
  "other/package.json": JSON.stringify({ dependencies: { vue: "^3.5.0", "vue-router": "^4.5.0" } }),
  "other/router.js": `import { createRouter } from "vue-router";\nexport default createRouter({ routes: [] });\n`,
};

test("the workflow migrates Vue Router 3 packages, bumps vue-router and lists what's left", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  assert.deepEqual(r.changes, {
    "package.json": JSON.stringify({ dependencies: { vue: "^2.7.16", "vue-router": "^4.0.0" } }),
    "src/router.js": `import { createRouter, createWebHistory } from "vue-router";
export default createRouter({
  history: createWebHistory(),
  linkActiveClass: "on",
  routes: [{ path: "/:pathMatch(.*)*", component: NotFound }],
});
`,
    "src/main.js": `import router from "./router";
router.isReady().then(() => {});
console.log(router.app);
`,
    "src/Nav.vue": `<template><router-link to="/" custom v-slot="{ navigate, isActive, isExactActive }"><li :class="{ on: isActive, 'router-link-exact-active': isExactActive }" @click="navigate" @keypress.enter="navigate" role="link">Home</li></router-link></template>\n`,
  });
  assert.deepEqual(r.output, {
    packages: ["."],
    leftForYou: ["src/main.js:3: router.app: Vue Router 4 has no router.app; keep the app from createApp() (or set router.app = app yourself after app.use(router))"],
  });
});

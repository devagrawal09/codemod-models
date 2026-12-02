import { test } from "node:test";
import assert from "node:assert/strict";

import { findHtmlSteps } from "../src/manual.ts";
import { manual } from "./harness.ts";

const store = `import Vuex from "vuex";\nexport default new Vuex.Store({});\n`;

test("the root store option is left for the Vue 2 to 3 migration", async () => {
  const steps = await manual({
    "src/main.js": `import Vue from "vue";\nimport store from "./store";\nnew Vue({ store, render: (h) => h("div") });\n`,
    "src/store.js": store,
  });
  assert.deepEqual(steps, ["3: new Vue({ store })"]);
});

test("Vue.use(Vuex) inside an expression is left", async () => {
  assert.deepEqual(await manual({ "a.js": `import Vue from "vue";\nimport Vuex from "vuex";\nexport default Vue.use(Vuex);\n` }), ["3: Vue.use(Vuex)"]);
});

test("store internals are left", async () => {
  const steps = await manual({
    "src/watch.js": `import store from "./store";\nstore._vm.$watch("n", () => {});\n`,
    "src/store.js": store,
  });
  assert.deepEqual(steps, ["2: store._vm"]);
});

test("Vue 2 $store type augmentations are left", async () => {
  const steps = await manual({
    "src/shims.d.ts": `import { Store } from "vuex";\ndeclare module "vue/types/vue" {\n  interface Vue { $store: Store<State> }\n}\n`,
  });
  assert.deepEqual(steps, [`2: declare module "vue/types/vue"`]);
});

test("Vuex 3 build paths in configuration strings are left", async () => {
  const steps = await manual({ "webpack.config.js": `module.exports = { resolve: { alias: { vuex$: "vuex/dist/vuex.esm.js" } } };\n` });
  assert.deepEqual(steps, ["1: vuex/dist/vuex.esm.js"]);
});

test("a Vuex 3 script tag in an HTML page is left", () => {
  assert.deepEqual(findHtmlSteps("index.html", `<html>\n<script src="https://unpkg.com/vuex@3.6.2/dist/vuex.js"></script>\n`).map((s) => s.split(": ")[0]), ["index.html:2"]);
});

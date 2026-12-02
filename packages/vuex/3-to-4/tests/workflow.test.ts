import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { runWorkflow } from "codemod/testing";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

const js = {
  "package.json": JSON.stringify({ dependencies: { vue: "^2.7.16", vuex: "^3.6.2" } }),
  "src/store/index.js": `import Vue from "vue";\nimport Vuex from "vuex";\nVue.use(Vuex);\nexport default new Vuex.Store({});\n`,
  "src/main.js": `import Vue from "vue";\nimport store from "./store";\nnew Vue({ store });\n`,
  "other/package.json": JSON.stringify({ dependencies: { vuex: "^4.1.0" } }),
  "other/store.js": `import { Store } from "vuex";\nexport default new Store({});\n`,
};

test("the workflow migrates packages on Vuex 3, bumps vuex and leaves other packages alone", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target: js });
  assert.deepEqual(r.changes, {
    "package.json": JSON.stringify({ dependencies: { vue: "^2.7.16", vuex: "^4.1.0" } }),
    "src/store/index.js": `import { createStore } from "vuex";\nexport default createStore({});\n`,
  });
});

test("the workflow returns what it leaves for a person", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target: js });
  assert.deepEqual((r.output as { leftForYou: string[] }).leftForYou.map((l) => l.split(": ").slice(0, 2).join(": ")), ["src/main.js:3: new Vue({ store })"]);
});

test("a TypeScript project that reads $store gets the $store type, with the store's state type", async () => {
  const r = await runWorkflow(workflow, {
    host: "quickjs",
    target: {
      "package.json": JSON.stringify({ dependencies: { vue: "^2.7.16", vuex: "^3.6.2" } }),
      "tsconfig.json": "{}",
      "src/store/index.ts": `import Vue from "vue";\nimport Vuex from "vuex";\nexport interface RootState { n: number }\nVue.use(Vuex);\nexport default new Vuex.Store<RootState>({ state: { n: 0 } });\n`,
      "src/App.vue": `<template><p>{{ $store.state.n }}</p></template>\n<script lang="ts">\nexport default {};\n</script>\n`,
    },
  });
  assert.equal(r.changes["src/vuex.d.ts"], `import type { Store } from "vuex";
import type { RootState } from "./store/index";

declare module "vue" {
  interface ComponentCustomProperties {
    $store: Store<RootState>;
  }
}
`);
});

import { test } from "node:test";
import assert from "node:assert/strict";

import { migrated } from "./harness.ts";

test("a Vuex 3 store module becomes createStore, without Vue.use(Vuex) and the imports it needed", async () => {
  const text = await migrated({
    "src/store/index.js": `import Vue from "vue";
import Vuex from "vuex";

import auth from "./auth";

Vue.use(Vuex);

export default new Vuex.Store({
  modules: { auth },
});
`,
    "src/store/auth.js": `export default { state: {} };\n`,
  });
  assert.equal(text, `import { createStore } from "vuex";

import auth from "./auth";

export default createStore({
  modules: { auth },
});
`);
});

test("Vue and Vuex imports stay while something else uses them", async () => {
  const text = await migrated({
    "store.js": `import Vue from "vue";\nimport Vuex from "vuex";\nVue.use(Vuex);\nVue.config.devtools = true;\nexport const helpers = Vuex.mapState;\nexport default new Vuex.Store({});\n`,
  });
  assert.equal(text, `import Vue from "vue";\nimport Vuex from "vuex";\nimport { createStore } from "vuex";\nVue.config.devtools = true;\nexport const helpers = Vuex.mapState;\nexport default createStore({});\n`);
});

test("a named Store import gives way to createStore, keeping the store's type", async () => {
  const text = await migrated({
    "store.ts": `import { Store } from "vuex";\nimport type { RootState } from "./types";\nexport const store = new Store<RootState>({ state: { n: 0 } });\n`,
  });
  assert.equal(text, `import { Store, createStore } from "vuex";\nimport type { RootState } from "./types";\nexport const store = createStore<RootState>({ state: { n: 0 } });\n`);
});

test("a CommonJS store calls createStore on the required Vuex", async () => {
  const text = await migrated({
    "store.js": `const Vue = require("vue");\nconst Vuex = require("vuex");\nVue.use(Vuex);\nmodule.exports = new Vuex.Store({});\n`,
  });
  assert.equal(text, `const Vuex = require("vuex");\nmodule.exports = Vuex.createStore({});\n`);
});

test("a store in a .vue script is migrated in place", async () => {
  const text = await migrated({
    "App.vue": `<template><div>{{ n }}</div></template>\n<script>\nimport Vue from "vue";\nimport Vuex from "vuex";\nVue.use(Vuex);\nconst store = new Vuex.Store({ state: { n: 1 } });\nexport default { store };\n</script>\n`,
  });
  assert.equal(text, `<template><div>{{ n }}</div></template>\n<script>\nimport { createStore } from "vuex";\nconst store = createStore({ state: { n: 1 } });\nexport default { store };\n</script>\n`);
});

const imports: [string, string, string][] = [
  ["a Vuex 3 build", `import { mapState } from "vuex/dist/vuex.esm.js";\n`, `import { mapState } from "vuex";\n`],
  ["vuex/types", `import type { Module } from "vuex/types";\n`, `import type { Module } from "vuex";\n`],
  ["the logger plugin", `import createLogger from "vuex/dist/logger";\n`, `import { createLogger } from "vuex";\n`],
  ["the logger plugin under another name", `import logger from 'vuex/dist/logger';\n`, `import { createLogger as logger } from 'vuex';\n`],
  ["the required logger plugin", `const createLogger = require("vuex/dist/logger");\n`, `const { createLogger } = require("vuex");\n`],
];

for (const [name, before, after] of imports) {
  test(`${name} is imported from vuex`, async () => {
    assert.equal(await migrated({ "a.ts": before }), after);
  });
}

test("component code is left as it is: map helpers, this.$store and the root store option", async () => {
  const source = `<template><p>{{ $store.state.n }}</p></template>\n<script>\nimport { mapGetters } from "vuex";\nexport default { computed: mapGetters(["total"]), methods: { go() { this.$store.dispatch("go"); } } };\n</script>\n`;
  assert.equal(await migrated({ "A.vue": source }), source);
});

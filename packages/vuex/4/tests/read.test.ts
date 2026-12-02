import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, read } from "./harness.ts";

// ---- Stores and installs -------------------------------------------------------

const stores: [string, string][] = [
  ["createStore", `import { createStore } from "vuex";\nexport default createStore({});`],
  ["an aliased createStore", `import { createStore as make } from "vuex";\nexport default make({});`],
  ["the default import's createStore", `import Vuex from "vuex";\nexport default Vuex.createStore({});`],
  ["new Store", `import { Store } from "vuex";\nexport default new Store({});`],
];

for (const [name, source] of stores) {
  test(`${name} makes a store`, async () => {
    assert.equal(await read(`return findStores(root).length;`, { "store.js": `${source}\n` }), 1);
  });
}

test("a local createStore is not Vuex's", async () => {
  assert.equal(await read(`return findStores(root).length;`, { "store.js": `const createStore = (o) => o;\nexport default createStore({});\n` }), 0);
});

test("installs record the app, the store and the injection key", async () => {
  const value = await read(`return findInstalls(root).map((i) => [i.kind, i.appNode.text(), i.storeNode.text(), i.keyNode?.text() ?? null]);`, {
    "src/store.js": `import { createStore } from "vuex";\nexport const key = Symbol();\nexport const store = createStore({});\n`,
    "src/main.js": `import { createApp } from "vue";\nimport { store, key } from "./store";\nimport router from "./router";\nconst app = createApp({});\napp.use(router);\napp.use(store, key);\nstore.install(app);\n`,
  }, { on: "src/main.js" });
  assert.deepEqual(value, [["use", "app", "store", "key"], ["install", "app", "store", null]]);
});

// ---- useStore and injection keys -------------------------------------------------

test("a useStore() result is a store receiver", async () => {
  const value = await read(`return findStoreUses(root).map((u) => [u.receiver, u.api, u.type ?? u.path.join(".")]);`, {
    "src/Counter.vue": `<script setup>\nimport { computed } from "vue";\nimport { useStore } from "vuex";\nconst store = useStore();\nconst count = computed(() => store.state.count);\nstore.dispatch("load");\n</script>\n`,
  });
  assert.deepEqual(value, [["useStore", "state", "count"], ["useStore", "dispatch", "load"]]);
});

test("injection keys are followed to their typed declaration in another file", async () => {
  const value = await read(`return findInjectionKeys(root).map((k) => [k.name, k.stateTypeNode?.text(), k.file, k.usedBy]);`, {
    "src/store.ts": `import { createStore, Store } from "vuex";\nimport type { InjectionKey } from "vue";\nexport interface State { n: number }\nexport const key: InjectionKey<Store<State>> = Symbol();\nexport const store = createStore<State>({ state: { n: 0 } });\n`,
    "src/use.ts": `import { useStore } from "vuex";\nimport { key } from "./store";\nexport const useCounter = () => useStore(key);\n`,
  }, { on: "src/use.ts" });
  assert.deepEqual(value, [["key", "State", "src/store.ts", ["useStore"]]]);
});

test("a ComponentCustomProperties declaration of $store is found", async () => {
  const value = await read(`return findComponentStoreTypes(root).map((t) => [t.module, t.typeNode?.text()]);`, {
    "src/vuex.d.ts": `import { Store } from "vuex";\ndeclare module "@vue/runtime-core" {\n  interface ComponentCustomProperties {\n    $store: Store<State>;\n  }\n}\n`,
  });
  assert.deepEqual(value, [["@vue/runtime-core", "Store<State>"]]);
});

// ---- The rest of the store API reads as before --------------------------------------

test("modules, context uses, map helpers and template $store reads work on a Vuex 4 store", async () => {
  const value = await read(
    `return [findStoreUses(root).map((u) => u.api + ":" + (u.fullType ?? u.path.join("."))), findMapHelpers(root).map((h) => h.entries.map((e) => e.fullTarget))];`,
    {
      "src/store/index.js": `import { createStore } from "vuex";\nimport cart from "./cart";\nexport default createStore({ modules: { cart } });\n`,
      "src/store/cart.js": `export default { namespaced: true, getters: { total: () => 0 } };\n`,
      "src/Cart.vue": `<template><p>{{ $store.getters["cart/total"] }}</p></template>\n<script>\nimport { mapGetters } from "vuex";\nexport default { computed: mapGetters("cart", ["total"]) };\n</script>\n`,
    },
    { on: "src/Cart.vue" },
  );
  assert.deepEqual(value, [["getters:cart/total"], [["cart/total"]]]);
});

test("a file whose package declares another vuex major is refused", async () => {
  const error = await failure(`return findStores(root).length;`, {
    "package.json": JSON.stringify({ dependencies: { vuex: "^3.6.2" } }),
    "store.js": `import { createStore } from "vuex";\nexport default createStore({});\n`,
  }, { on: "store.js" });
  assert.match(error, /declares vuex \^3\.6\.2; vuex\(\) reads Vuex 4/);
});

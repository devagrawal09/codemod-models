import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

// ---- Recognizing Vuex ----------------------------------------------------------

const constructors: [string, string][] = [
  ["the default import", `import Vuex from "vuex";\nexport default new Vuex.Store({});`],
  ["a renamed default import", `import X from "vuex";\nexport default new X.Store({});`],
  ["a namespace import", `import * as Vuex from "vuex";\nexport default new Vuex.Store({});`],
  ["the named Store", `import { Store } from "vuex";\nexport default new Store({});`],
  ["an aliased Store", `import { Store as VStore } from "vuex";\nexport default new VStore({});`],
  ["require", `const Vuex = require("vuex");\nmodule.exports = new Vuex.Store({});`],
  ["a destructured require", `const { Store } = require("vuex");\nmodule.exports = new Store({});`],
  ["a dist build", `import Vuex from "vuex/dist/vuex.esm.js";\nexport default new Vuex.Store({});`],
];

for (const [name, source] of constructors) {
  test(`new Store through ${name} is a store`, async () => {
    assert.equal(await read(`return findStores(root).length;`, { "store.js": `${source}\n` }), 1);
  });
}

test("a local class named Store is not a store", async () => {
  const value = await read(`return findStores(root).length;`, { "store.js": `class Store {}\nexport default new Store({});\n` });
  assert.equal(value, 0);
});

test("a store records the variable it is assigned to and its type arguments", async () => {
  const value = await read(`const [s] = findStores(root); return [s.name, s.typeArgumentsNode?.text()];`, {
    "store.ts": `import Vuex from "vuex";\ninterface RootState { n: number }\nconst store = new Vuex.Store<RootState>({ state: { n: 0 } });\nexport default store;\n`,
  });
  assert.deepEqual(value, ["store", "<RootState>"]);
});

test("Vue.use(Vuex) is an install, a use of another plugin is not", async () => {
  const value = await read(`return findInstalls(root).map((i) => [i.receiverNode.text(), !!i.statementNode]);`, {
    "store.js": `import Vue from "vue";\nimport Vuex from "vuex";\nimport Router from "vue-router";\nVue.use(Router);\nVue.use(Vuex);\n`,
  });
  assert.deepEqual(value, [["Vue", true]]);
});

test("a store in a .vue file's script is found", async () => {
  const value = await read(`return findStores(root).map((s) => s.line);`, {
    "App.vue": `<template><div /></template>\n<script>\nimport Vuex from "vuex";\nconst store = new Vuex.Store({});\nexport default { store };\n</script>\n`,
  });
  assert.deepEqual(value, [4]);
});

// ---- Options ---------------------------------------------------------------------

const storeFile = `import Vuex from "vuex";
import logger from "./logger";
export default new Vuex.Store({
  state: () => ({ count: 0 }),
  getters: { double: (state) => state.count * 2 },
  mutations: {
    increment(state) { state.count++; },
    "reset": function (state) { state.count = 0; },
  },
  actions: {
    async load({ commit }) {},
    global: { root: true, handler(ctx) {} },
  },
  strict: process.env.NODE_ENV !== "production",
  devtools: true,
  plugins: [logger],
});
`;

test("store options read state, getters, mutations, actions, strict, devtools and plugins", async () => {
  const value = await read(
    `const o = storeOptionsOf(findStores(root)[0].node);
     return { state: o.stateKind, getters: o.getters.map((g) => g.name), mutations: o.mutations.map((m) => [m.name, m.keyKind]),
       actions: o.actions.map((a) => [a.name, a.root, !!a.handlerNode]), strict: !!o.strictNode, devtools: o.devtoolsNode.text(), plugins: o.pluginNodes.map((p) => p.text()) };`,
    { "store.js": storeFile },
  );
  assert.deepEqual(value, {
    state: "function",
    getters: ["double"],
    mutations: [["increment", "identifier"], ["reset", "string"]],
    actions: [["load", false, true], ["global", true, true]],
    strict: true,
    devtools: "true",
    plugins: ["logger"],
  });
});

test("computed keys take their types from constants in another file", async () => {
  const value = await read(`return storeOptionsOf(findStores(root)[0].node).mutations.map((m) => [m.name, m.constant]);`, {
    "store/types.js": `export const SET_USER = "setUser";\nexport const LOG_OUT = "logOut";\n`,
    "store/index.js": `import Vuex from "vuex";\nimport * as types from "./types";\nimport { SET_USER } from "./types";\nexport default new Vuex.Store({ mutations: { [SET_USER](s, u) {}, [types.LOG_OUT]: (s) => {} } });\n`,
  }, { on: "store/index.js" });
  assert.deepEqual(value, [["setUser", "SET_USER"], ["logOut", "types.LOG_OUT"]]);
});

test("options parts written as shorthand constants and spreads are followed", async () => {
  const value = await read(`return storeOptionsOf(findStores(root)[0].node).actions.map((a) => a.name);`, {
    "store.js": `import Vuex from "vuex";\nconst base = { a() {} };\nconst actions = { ...base, b() {} };\nexport default new Vuex.Store({ actions });\n`,
  });
  assert.deepEqual(value, ["a", "b"]);
});

// ---- Modules ----------------------------------------------------------------------

test("modules imported from other files get their paths and namespaces", async () => {
  const value = await read(`return findModules(root).map((m) => [m.path.join("/"), m.namespace, m.file]);`, {
    "src/store/index.js": `import Vuex from "vuex";\nimport auth from "./auth";\nimport { cart } from "@/store/cart";\nexport default new Vuex.Store({ modules: { auth, shop: { namespaced: true, modules: { cart } } } });\n`,
    "src/store/auth.js": `const state = { user: null };\nexport default { namespaced: true, state };\n`,
    "src/store/cart.js": `export const cart = { namespaced: true, state: () => ({ items: [] }) };\n`,
  }, { on: "src/store/index.js" });
  assert.deepEqual(value, [
    ["", "", "src/store/index.js"],
    ["auth", "auth/", "src/store/auth.js"],
    ["shop", "shop/", "src/store/index.js"],
    ["shop/cart", "shop/cart/", "src/store/cart.js"],
  ]);
});

test("a module file knows which module it is", async () => {
  const value = await read(`return moduleOf(root.find({ rule: { kind: "object" } }))?.path;`, {
    "store/auth.js": `export default { state: {} };\n`,
    "store/index.js": `import Vuex from "vuex";\nimport auth from "./auth";\nexport default new Vuex.Store({ modules: { account: auth } });\n`,
  }, { on: "store/auth.js" });
  assert.deepEqual(value, ["account"]);
});

test("registerModule adds a module under its parent's namespace", async () => {
  const value = await read(`return storeTree().map((m) => [m.path.join("/"), m.namespace, m.registeredBy]);`, {
    "store.js": `import Vuex from "vuex";\nexport default new Vuex.Store({ modules: { admin: { namespaced: true } } });\n`,
    "Panel.vue": `<script>\nexport default { created() { this.$store.registerModule(["admin", "users"], { namespaced: true, state: {} }); } };\n</script>\n`,
  }, { on: "store.js" });
  assert.deepEqual(value, [["", "", "store"], ["admin", "admin/", "modules"], ["admin/users", "admin/users/", "registerModule"]]);
});

import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, read, rewrite } from "./harness.ts";

const replaceAll = `commitChanges(findStores(root).filter((s) => s.kind === "new").flatMap((s) => replaceStoreConstructor(s.node)));`;

test("new Vuex.Store(options) becomes createStore(options), imported from vuex", async () => {
  const text = await rewrite(replaceAll, {
    "store.js": `import Vuex from "vuex";\nexport default new Vuex.Store({ state: {} });\n`,
  });
  assert.equal(text, `import Vuex from "vuex";\nimport { createStore } from "vuex";\nexport default createStore({ state: {} });\n`);
});

test("the store's type arguments are kept", async () => {
  const text = await rewrite(replaceAll, {
    "store.ts": `import { Store } from "vuex";\ninterface S { n: number }\nexport const store = new Store<S>({ state: { n: 0 } });\n`,
  });
  assert.equal(text, `import { Store, createStore } from "vuex";\ninterface S { n: number }\nexport const store = createStore<S>({ state: { n: 0 } });\n`);
});

test("a store in a .vue script is rewritten in place", async () => {
  const text = await rewrite(replaceAll, {
    "App.vue": `<template><div /></template>\n<script>\nimport { Store } from "vuex";\nconst store = new Store({});\nexport default { store };\n</script>\n`,
  });
  assert.equal(text, `<template><div /></template>\n<script>\nimport { Store, createStore } from "vuex";\nconst store = createStore({});\nexport default { store };\n</script>\n`);
});

test("replaceStoreConstructor refuses a node that is not new Store()", async () => {
  const error = await failure(`replaceStoreConstructor(findStores(root)[0].node);`, {
    "store.js": `import { createStore } from "vuex";\nexport default createStore({});\n`,
  });
  assert.match(error, /store\.js:2: replaceStoreConstructor\(\) takes a `new Store\(\.\.\.\)` of vuex/);
});

test("importFromVuex adds the export to the file's vuex import", async () => {
  const text = await rewrite(`const { name, changes } = importFromVuex(root, "createLogger"); commitChanges(changes);`, {
    "store.js": `import { createStore } from "vuex";\nexport default createStore({});\n`,
  });
  assert.equal(text, `import { createStore, createLogger } from "vuex";\nexport default createStore({});\n`);
});

test("addComponentStoreType declares $store on every component with the state type", async () => {
  const value = await read(`return addComponentStoreType("src/vuex.d.ts", { stateType: "RootState", stateFrom: "./store" })[0].text;`, {
    "store.js": `export {};\n`,
  });
  assert.equal(value, `import type { Store } from "vuex";
import type { RootState } from "./store";

declare module "vue" {
  interface ComponentCustomProperties {
    $store: Store<RootState>;
  }
}
`);
});

test("a store of a required Vuex calls createStore on that binding", async () => {
  const text = await rewrite(replaceAll, {
    "store.js": `const Vuex = require("vuex");\nmodule.exports = new Vuex.Store({});\n`,
  });
  assert.equal(text, `const Vuex = require("vuex");\nmodule.exports = Vuex.createStore({});\n`);
});

import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const summary = `return findStoreUses(root).map((u) => [u.receiver, u.api, u.fullType ?? u.path.join(".")]);`;

const store = `import Vuex from "vuex";\nexport default new Vuex.Store({});\n`;

test("this.$store uses in a component script are read with their types and state paths", async () => {
  const value = await read(summary, {
    "src/types.js": `export const LOGIN = "login";\n`,
    "src/Login.vue": `<script>
import { LOGIN } from "./types";
export default {
  computed: { user() { return this.$store.state.auth.user; }, admin() { return this.$store.getters["auth/isAdmin"]; } },
  methods: { submit() { this.$store.dispatch(LOGIN, {}); this.$store.commit({ type: "reset" }); } },
};
</script>
`,
  }, { on: "src/Login.vue" });
  assert.deepEqual(value, [
    ["instance", "state", "auth.user"],
    ["instance", "getters", "auth/isAdmin"],
    ["instance", "dispatch", "login"],
    ["instance", "commit", "reset"],
  ]);
});

test("$store in template interpolations and bindings is read", async () => {
  const value = await read(summary, {
    "src/Nav.vue": `<template>\n  <nav :class="{ on: $store.getters.isOpen }">{{ $store.state.user.name }}<button @click="$store.commit('toggle')" /></nav>\n</template>\n<script>\nexport default {};\n</script>\n`,
  });
  assert.deepEqual(value, [
    ["instance", "getters", "isOpen"],
    ["instance", "state", "user.name"],
    ["instance", "commit", "toggle"],
  ]);
});

test("a store imported from its module is a store receiver; a look-alike object is not", async () => {
  const value = await read(summary, {
    "src/store/index.js": store,
    "src/main.js": `import store from "./store";\nconst other = { dispatch() {} };\nstore.dispatch("init");\nother.dispatch("init");\n`,
  }, { on: "src/main.js" });
  assert.deepEqual(value, [["store", "dispatch", "init"]]);
});

test("a dispatched variable lists every type its branches may hold", async () => {
  const value = await read(`return findStoreUses(root).map((u) => [u.type, u.types]);`, {
    "src/A.vue": `<script>\nexport default { methods: { toggle(on) { const action = on ? "add" : "remove"; this.$store.dispatch(action); } } };\n</script>\n`,
  });
  assert.deepEqual(value, [[null, ["add", "remove"]]]);
});

test("an action's context uses get the module's namespace unless committed with root: true", async () => {
  const value = await read(`return findStoreUses(root).map((u) => [u.receiver, u.api, u.fullType ?? u.path.join("."), u.root]);`, {
    "store/index.js": `import Vuex from "vuex";\nimport cart from "./cart";\nexport default new Vuex.Store({ modules: { cart } });\n`,
    "store/cart.js": `export default {
  namespaced: true,
  actions: {
    add(context, item) { context.commit("push", item); context.commit("notify", item, { root: true }); },
    clear({ commit, state, rootGetters }) { if (state.open && rootGetters.ready) commit("empty"); },
  },
};
`,
  }, { on: "store/cart.js" });
  assert.deepEqual(value, [
    ["context", "commit", "cart/push", false],
    ["context", "commit", "notify", true],
    ["context", "state", "open", false],
    ["context", "rootGetters", "ready", false],
    ["context", "commit", "cart/empty", false],
  ]);
});

test("a plugin's store argument is a store receiver", async () => {
  const value = await read(summary, {
    "store.js": `import Vuex from "vuex";\nconst persist = (store) => { store.subscribe((m, state) => {}); };\nexport default new Vuex.Store({ plugins: [persist] });\n`,
  });
  assert.deepEqual(value, [["plugin", "subscribe", ""]]);
});

test("every store method is read: watch, subscribeAction, replaceState, hotUpdate", async () => {
  const value = await read(`return findStoreUses(root).map((u) => u.api);`, {
    "store.js": `import Vuex from "vuex";
const store = new Vuex.Store({});
store.watch((s) => s.n, () => {});
store.subscribeAction({ before() {} });
store.replaceState({});
store.hotUpdate({ mutations: {} });
`,
  });
  assert.deepEqual(value, ["watch", "subscribeAction", "replaceState", "hotUpdate"]);
});

test("dynamic modules record their paths and preserveState", async () => {
  const value = await read(`return findDynamicModules(root).map((m) => [m.method, m.path, m.preserveState]);`, {
    "A.vue": `<script>
import cart from "./cart";
export default {
  created() { if (!this.$store.hasModule("cart")) this.$store.registerModule("cart", cart, { preserveState: true }); },
  destroyed() { this.$store.unregisterModule(["shop", "cart"]); },
};
</script>
`,
    "cart.js": `export default { state: {} };\n`,
  }, { on: "A.vue" });
  assert.deepEqual(value, [
    ["hasModule", ["cart"], false],
    ["registerModule", ["cart"], true],
    ["unregisterModule", ["shop", "cart"], false],
  ]);
});

import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const entries = `return findMapHelpers(root).map((h) => [h.helper, h.section, h.entries.map((e) => [e.local, e.fullTarget ?? e.statePath])]);`;

test("array and object forms map local names to state, getters, mutations and actions", async () => {
  const value = await read(entries, {
    "A.vue": `<script>
import { mapState, mapGetters, mapMutations, mapActions } from "vuex";
export default {
  computed: { ...mapState(["count"]), ...mapGetters({ total: "cartTotal" }) },
  methods: { ...mapMutations(["increment"]), ...mapActions({ load: "fetchAll" }) },
};
</script>
`,
  });
  assert.deepEqual(value, [
    ["mapState", "computed", [["count", "count"]]],
    ["mapGetters", "computed", [["total", "cartTotal"]]],
    ["mapMutations", "methods", [["increment", "increment"]]],
    ["mapActions", "methods", [["load", "fetchAll"]]],
  ]);
});

test("a namespace argument prefixes each target", async () => {
  const value = await read(entries, {
    "A.js": `import Vuex from "vuex";\nexport default { computed: { ...Vuex.mapGetters("account/profile", ["name"]) } };\n`,
  });
  assert.deepEqual(value, [["mapGetters", "computed", [["name", "account/profile/name"]]]]);
});

test("mapState's function form records the state path it reads", async () => {
  const value = await read(entries, {
    "A.vue": `<script>\nimport { mapState } from "vuex";\nexport default { computed: mapState({ errors: (state) => state.auth.errors, n(state) { return state.count + 1; } }) };\n</script>\n`,
  });
  assert.deepEqual(value, [["mapState", null, [["errors", ["auth", "errors"]], ["n", null]]]]);
});

test("helpers from createNamespacedHelpers take its namespace", async () => {
  const value = await read(entries, {
    "A.js": `import { createNamespacedHelpers } from "vuex";
const { mapState, mapActions: mapCartActions } = createNamespacedHelpers("cart");
const helpers = createNamespacedHelpers("user");
export default { computed: { ...mapState(["items"]), ...helpers.mapGetters(["name"]) }, methods: mapCartActions(["checkout"]) };
`,
  });
  assert.deepEqual(value, [
    ["mapState", "computed", [["items", "cart/items"]]],
    ["mapGetters", "computed", [["name", "user/name"]]],
    ["mapActions", null, [["checkout", "cart/checkout"]]],
  ]);
});

test("createNamespacedHelpers records its namespace and the helpers taken from it", async () => {
  const value = await read(`return findNamespacedHelpers(root).map((h) => [h.namespace, h.bindings, h.objectName]);`, {
    "A.js": `import { createNamespacedHelpers } from "vuex";\nconst { mapState, mapActions: act } = createNamespacedHelpers("cart");\n`,
  });
  assert.deepEqual(value, [["cart", { mapState: "mapState", mapActions: "act" }, null]]);
});

test("a local function named mapState is not Vuex's", async () => {
  const value = await read(`return findMapHelpers(root).length;`, {
    "A.js": `const mapState = (x) => x;\nexport default { computed: mapState(["a"]) };\n`,
  });
  assert.equal(value, 0);
});

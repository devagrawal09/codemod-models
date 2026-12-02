import { test } from "node:test";
import assert from "node:assert/strict";

import { after, migrate } from "./harness.ts";

test("Vue.nextTick becomes the nextTick import", async () => {
  const out = await after("src/a.js", `import Vue from "vue";\nVue.nextTick(() => {});\n`);
  assert.equal(out, `import { nextTick } from "vue";\nnextTick(() => {});\n`);
});

test("Vue.observable becomes reactive", async () => {
  const out = await after("src/a.js", `import Vue from "vue";\nexport const state = Vue.observable({ n: 0 });\n`);
  assert.equal(out, `import { reactive } from "vue";\nexport const state = reactive({ n: 0 });\n`);
});

test("Vue.extend becomes defineComponent", async () => {
  const out = await after("src/a.js", `import Vue from "vue";\nexport default Vue.extend({ name: "A" });\n`);
  assert.equal(out, `import { defineComponent } from "vue";\nexport default defineComponent({ name: "A" });\n`);
});

test("Vue.set and Vue.delete become plain assignment and delete", async () => {
  const out = await after("src/a.js", `import Vue from "vue";\nVue.set(state.user, "name", name);\nVue.delete(state.user, "age");\n`);
  assert.equal(out, `state.user.name = name;\ndelete state.user.age;\n`);
});

test("this.$set and this.$delete become plain assignment and delete", async () => {
  const out = await after("src/a.js", `export default {\n  methods: {\n    f() {\n      this.$set(this.items, i, item);\n      this.$delete(this.map, key);\n    },\n  },\n};\n`);
  assert.match(out, /this\.items\[i\] = item;\n      delete this\.map\[key\];/);
});

test("Vue.use of the router or the store is removed: the root instance installs them", async () => {
  const out = await after("src/router.js", `import Vue from "vue";\nimport Router from "vue-router";\nVue.use(Router);\nexport default new Router({ routes: [] });\n`);
  assert.doesNotMatch(out, /Vue\.use/);
});

test("Vue.use of any other plugin outside the root file is left for a person", async () => {
  const r = await migrate({ "src/plugins.js": `import Vue from "vue";\nimport Toast from "vue-toast";\nVue.use(Toast);\n` });
  assert.match(r.manual.join("\n"), /src\/plugins\.js:3: Vue\.use/);
});

test("a removed statement takes its line with it", async () => {
  const out = await after("src/router.js", `import Vue from "vue";\nimport Router from "vue-router";\n\nVue.use(Router);\n\nexport default new Router({ routes: [] });\n`);
  assert.equal(out, `import Router from "vue-router";\n\nexport default new Router({ routes: [] });\n`);
});

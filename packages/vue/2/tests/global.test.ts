import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

test("global API uses give their path, call arguments and assigned value", async () => {
  const out = await read(`return findGlobalApiUses(root).map((u) => [u.path, u.argNodes.length, u.valueNode && u.valueNode.text()]);`, {
    "main.js": `import Vue from "vue";\nVue.config.productionTip = false;\nVue.prototype.$http = axios;\nVue.nextTick(() => {});\nVue.set(obj, "a", 1);\n`,
  });
  assert.deepEqual(out, [["config.productionTip", 0, "false"], ["prototype.$http", 0, "axios"], ["nextTick", 1, null], ["set", 3, null]]);
});

test("a local named Vue is not the constructor", async () => {
  const out = await read(`return findGlobalApiUses(root).map((u) => u.path);`, {
    "main.js": `import Vue from "vue";\nfunction f(Vue) { Vue.use(x); }\nVue.use(y);\n`,
  });
  assert.deepEqual(out, ["use"]);
});

test("registrations give their kind, name and value", async () => {
  const out = await read(`return findGlobalRegistrations(root).map((r) => [r.kind, r.name, r.valueNode && r.valueNode.text(), r.optionsNode && r.optionsNode.text()]);`, {
    "main.js": `import Vue from "vue";\nVue.use(Router);\nVue.use(Toast, { timeout: 2 });\nVue.filter("date", formatDate);\nVue.mixin(tracking);\nVue.component("Icon", Icon);\n`,
  });
  assert.deepEqual(out, [
    ["use", null, "Router", null],
    ["use", null, "Toast", "{ timeout: 2 }"],
    ["filter", "date", "formatDate", null],
    ["mixin", null, "tracking", null],
    ["component", "Icon", "Icon", null],
  ]);
});

test("a root instance gives its mount target, root component and plugin options", async () => {
  const out = await read(`return findRootInstances(root).map((r) => [r.mountNode.text(), r.appNode.text(), r.pluginOptions.map((p) => p.name), r.mountCall !== null]);`, {
    "main.js": `import Vue from "vue";\nnew Vue({ router, store, i18n, render: (h) => h(App) }).$mount("#app");\n`,
  });
  assert.deepEqual(out, [['"#app"', "App", ["router", "store", "i18n"], true]]);
});

test("a root instance mounted with el has no mount call", async () => {
  const out = await read(`return findRootInstances(root).map((r) => [r.mountNode.text(), r.mountCall]);`, {
    "main.js": `import Vue from "vue";\nnew Vue({ el: "#app", template: "<App/>", components: { App } });\n`,
  });
  assert.deepEqual(out, [['"#app"', null]]);
});

test("new Vue() with nothing to mount is an event bus", async () => {
  const out = await read(`return findRootInstances(root).map((r) => r.isEventBus);`, {
    "bus.js": `import Vue from "vue";\nexport const bus = new Vue();\n`,
  });
  assert.deepEqual(out, [true]);
});

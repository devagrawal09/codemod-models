import { test } from "node:test";
import assert from "node:assert/strict";

import { after, migrate } from "./harness.ts";

test("new Vue with a render function becomes createApp and mount", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
new Vue({ render: (h) => h(App) }).$mount("#app");
`);
  assert.equal(out, `import App from "./App.vue";
import { createApp } from "vue";
const app = createApp(App);
app.mount("#app");
`);
});

test("options the root instance passed become app.use", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
import router from "./router";
import store from "./store";
new Vue({ router, store, render: (h) => h(App) }).$mount("#app");
`);
  assert.match(out, /app\.use\(router\);\napp\.use\(store\);\napp\.mount\("#app"\);/);
});

test("Vue.component, Vue.directive and Vue.mixin in the root file move onto the app", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
import Card from "./Card.vue";
Vue.component("Card", Card);
Vue.directive("focus", focus);
Vue.mixin(tracking);
new Vue({ render: (h) => h(App) }).$mount("#app");
`);
  assert.match(out, /app\.component\("Card", Card\);\napp\.directive\("focus", focus\);\napp\.mixin\(tracking\);/);
  assert.doesNotMatch(out, /Vue\./);
});

test("Vue.prototype properties become app.config.globalProperties", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
Vue.prototype.$http = http;
new Vue({ render: (h) => h(App) }).$mount("#app");
`);
  assert.match(out, /app\.config\.globalProperties\.\$http = http;/);
});

test("Vue.config.productionTip is dropped", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
Vue.config.productionTip = false;
new Vue({ render: (h) => h(App) }).$mount("#app");
`);
  assert.doesNotMatch(out, /productionTip/);
});

test("Vue.config.ignoredElements becomes compilerOptions.isCustomElement", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
Vue.config.ignoredElements = ["ion-icon"];
new Vue({ render: (h) => h(App) }).$mount("#app");
`);
  assert.match(out, /app\.config\.compilerOptions\.isCustomElement = \(tag\) => \["ion-icon"\]\.some\(/);
});

test("global filters become $filters on the app", async () => {
  const out = await after("src/main.js", `import Vue from "vue";
import App from "./App.vue";
Vue.filter("date", formatDate);
new Vue({ render: (h) => h(App) }).$mount("#app");
`);
  assert.match(out, /app\.config\.globalProperties\.\$filters = \{\n  date: formatDate,\n\};/);
});

test("a Vue instance used as an event bus is left for a person", async () => {
  const r = await migrate({ "src/bus.js": `import Vue from "vue";\nexport const bus = new Vue();\n` });
  assert.equal(r.changes["src/bus.js"], undefined);
  assert.match(r.manual.join("\n"), /src\/bus\.js:2: .*event bus/);
});

import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const apps = `return findApps(root).map((a) => [a.factory, a.rootNode.text(), a.nameNode && a.nameNode.text(), a.calls.map((c) => c.method), a.mountNode && a.mountNode.text()]);`;

test("a chained app gives its root component, calls and mount target", async () => {
  const out = await read(apps, { "main.js": `import { createApp } from "vue";\ncreateApp(App).use(router).use(store).mount("#app");\n` });
  assert.deepEqual(out, [["createApp", "App", null, ["use", "use", "mount"], '"#app"']]);
});

test("an app held in a const gives the calls made through its name", async () => {
  const out = await read(apps, {
    "main.ts": `import { createApp } from "vue";\nconst app = createApp(App, { msg: "hi" });\napp.use(router);\napp.component("Icon", Icon);\napp.mount("#app");\n`,
  });
  assert.deepEqual(out, [["createApp", "App", "app", ["use", "component", "mount"], '"#app"']]);
});

test("config assignments give their path and value", async () => {
  const out = await read(`return findApps(root).flatMap((a) => a.config.map((c) => [c.path, c.valueNode.text()]));`, {
    "main.js": `import { createApp } from "vue";\nconst app = createApp(App);\napp.config.globalProperties.$http = axios;\napp.config.errorHandler = report;\n`,
  });
  assert.deepEqual(out, [["globalProperties.$http", "axios"], ["errorHandler", "report"]]);
});

test("createSSRApp is an app too", async () => {
  const out = await read(`return findApps(root).map((a) => a.factory);`, { "entry.js": `import { createSSRApp } from "vue";\nexport const make = () => createSSRApp(App);\n` });
  assert.deepEqual(out, ["createSSRApp"]);
});

test("a createApp from another library is not an app", async () => {
  const out = await read(`return findApps(root).length;`, { "main.js": `import { createApp } from "petite-vue";\ncreateApp({}).mount();\n` });
  assert.equal(out, 0);
});

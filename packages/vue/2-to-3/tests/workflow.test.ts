import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { runWorkflow } from "codemod/testing";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

const target = {
  "package.json": JSON.stringify({
    dependencies: { vue: "^2.7.16" },
    devDependencies: { "@vitejs/plugin-vue2": "^2.3.1", vite: "^5.4.0", "vue-template-compiler": "^2.7.16" },
  }),
  "vite.config.js": `import { defineConfig } from "vite";\nimport vue from "@vitejs/plugin-vue2";\nexport default defineConfig({ plugins: [vue()] });\n`,
  "src/main.js": `import Vue from "vue";\nimport App from "./App.vue";\nnew Vue({ render: (h) => h(App) }).$mount("#app");\n`,
  "src/Field.vue": `<template>\n  <input :value="value" @input="$emit('input', $event.target.value)">\n</template>\n\n<script>\nexport default { props: ["value"] };\n</script>\n`,
  "src/App.vue": `<template>\n  <Field :value="name" @input="name = $event" />\n</template>\n\n<script>\nimport Field from "./Field.vue";\nexport default {\n  components: { Field },\n  data() { return { name: "" }; },\n  mounted() { this.$on("reset", () => {}); },\n};\n</script>\n`,
  "other/package.json": JSON.stringify({ dependencies: { vue: "^3.5.13" } }),
  "other/A.vue": `<template>\n  <div @click.native="f" />\n</template>\n`,
};

test("the workflow migrates Vue 2 packages, their build packages and the parents of moved v-models", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  if (r.error) throw r.error;
  const pkg = JSON.parse(r.changes["package.json"]!);
  assert.deepEqual(pkg, {
    dependencies: { vue: "^3.5.13" },
    devDependencies: { "@vitejs/plugin-vue": "^5.2.4", vite: "^5.4.0" },
  });
  assert.match(r.changes["vite.config.js"]!, /import vue from "@vitejs\/plugin-vue";/);
  assert.match(r.changes["src/main.js"]!, /createApp\(App\)/);
  assert.match(r.changes["src/Field.vue"]!, /:value="modelValue" @input="\$emit\('update:modelValue'/);
  assert.match(r.changes["src/App.vue"]!, /<Field :modelValue="name" @update:modelValue="name = \$event" \/>/);
  assert.match(String(r.output && (r.output as { leftForYou: string[] }).leftForYou), /src\/App\.vue:10: \$on/);
});

test("the workflow leaves packages already on Vue 3 alone", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  assert.equal(r.changes["other/A.vue"], undefined);
  assert.equal(r.changes["other/package.json"], undefined);
});

test("the workflow reads the result as Vue 3 and lists events emitted under a name it can't read", async () => {
  const r = await runWorkflow(workflow, {
    host: "quickjs",
    target: {
      "package.json": JSON.stringify({ dependencies: { vue: "^2.7.16" } }),
      "src/A.vue": `<template>\n  <div />\n</template>\n\n<script>\nexport default {\n  methods: { f(name) { this.$emit("open"); this.$emit(name); } },\n};\n</script>\n`,
    },
  });
  if (r.error) throw r.error;
  assert.match(r.changes["src/A.vue"]!, /emits: \["open"\]/);
  assert.match((r.output as { leftForYou: string[] }).leftForYou.join("\n"), /src\/A\.vue:7: \$emit: the event name isn't a string/);
});

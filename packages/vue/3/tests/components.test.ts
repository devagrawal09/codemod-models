import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const kinds = `return findComponents(root).map((c) => [c.kind, c.name]);`;
const script = (body: string) => `<template><div /></template>\n<script>\n${body}\n</script>\n`;
const first = (expr: string) => `const [c] = findComponents(root); return ${expr};`;

test("a .vue file's default export, plain or in defineComponent, is its component", async () => {
  const out = await read(kinds, {
    "A.vue": script(`import { defineComponent } from "vue";\nexport default defineComponent({ name: "Row" })`),
  });
  assert.deepEqual(out, [["sfc", "Row"]]);
});

test("defineComponent outside a .vue file is a component", async () => {
  const out = await read(kinds, { "a.ts": `import { defineComponent } from "vue";\nexport const Base = defineComponent({ name: "Base" });\n` });
  assert.deepEqual(out, [["define", "Base"]]);
});

test("app.component registers a global component on an app", async () => {
  const out = await read(kinds, {
    "main.js": `import { createApp } from "vue";\nconst app = createApp(App);\napp.component("todo-item", { props: ["todo"] });\nother.component("x", {});\n`,
  });
  assert.deepEqual(out, [["global", "todo-item"]]);
});

test("an object in a components option is an inline component", async () => {
  const out = await read(kinds, { "A.vue": script(`export default { name: "A", components: { Inner: { name: "Inner" } } }`) });
  assert.deepEqual(out, [["sfc", "A"], ["inline", "Inner"]]);
});

test("lifecycle hooks use Vue 3's names", async () => {
  const out = await read(first(`findLifecycleHooks(c).map((h) => h.name)`), {
    "A.vue": script(`export default { beforeUnmount() {}, unmounted() {}, beforeDestroy() {}, renderTracked() {} }`),
  });
  assert.deepEqual(out, ["beforeUnmount", "unmounted", "renderTracked"]);
});

test("emits in the array and object forms are declarations", async () => {
  const out = await read(`return findComponents(root).map((c) => findEmits(c).map((e) => [e.event, e.validatorNode && e.validatorNode.kind()]));`, {
    "A.vue": script(`export default { emits: { save: (v) => !!v, close: null } }`),
    "B.vue": script(`export default { emits: ["update:modelValue"] }`),
  }, { on: "A.vue" });
  assert.deepEqual(out, [[["save", "arrow_function"], ["close", null]]]);
});

test("a prop with an update event is a v-model the component supports", async () => {
  const out = await read(first(`findModels(c)`), {
    "A.vue": script(`export default { props: ["modelValue", "title"], emits: ["update:modelValue", "update:title", "update:other"] }`),
  });
  assert.deepEqual(out, [{ prop: "modelValue", event: "update:modelValue" }, { prop: "title", event: "update:title" }]);
});

test("emit calls come from this.$emit and setup's context", async () => {
  const out = await read(first(`findEmitCalls(c).map((e) => e.event)`), {
    "A.vue": script(`export default { setup(props, { emit }) { emit("open"); }, methods: { save() { this.$emit("save") } } }`),
  });
  assert.deepEqual(out, ["open", "save"]);
});

test("$emit calls in the template are emit calls of the file's component", async () => {
  const out = await read(first(`findEmitCalls(c).map((e) => e.event)`), {
    "A.vue": `<template>\n  <input @input="$emit('input', $event.target.value)">\n</template>\n\n<script>\nexport default { methods: { save() { this.$emit("save") } } };\n</script>\n`,
  });
  assert.deepEqual(out, ["save", "input"]);
});

test("setup's context object's emit is an emit call", async () => {
  const out = await read(first(`findEmitCalls(c).map((e) => e.event)`), {
    "A.vue": script(`export default { setup(props, ctx) { ctx.emit("open") } }`),
  });
  assert.deepEqual(out, ["open"]);
});

test("props, data, computed, methods and watchers are read as in Vue 2's options", async () => {
  const out = await read(first(`[findProps(c).map((p) => p.name), findData(c).map((d) => d.name), findComputed(c).map((m) => m.name), findMethods(c).map((m) => m.name), findWatchers(c).map((w) => w.source)]`), {
    "A.vue": script(`export default { props: { a: String }, data: () => ({ b: 1 }), computed: { c() {} }, methods: { d() {} }, watch: { b() {} } }`),
  });
  assert.deepEqual(out, [["a"], ["b"], ["c"], ["d"], ["b"]]);
});

test("app.directive definitions use Vue 3's hook names", async () => {
  const out = await read(`return findDirectiveDefinitions(root).map((d) => [d.name, d.scope, d.hooks.map((h) => h.name)]);`, {
    "main.js": `import { createApp } from "vue";\ncreateApp(App).directive("focus", { mounted(el) { el.focus() } }).mount("#app");\n`,
  });
  assert.deepEqual(out, [["focus", "global", ["mounted"]]]);
});

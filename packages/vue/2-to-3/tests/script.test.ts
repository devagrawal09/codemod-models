import { test } from "node:test";
import assert from "node:assert/strict";

import { after, migrate } from "./harness.ts";

const sfc = (script: string, template = "<div></div>") => `<template>\n  ${template}\n</template>\n\n<script>\n${script}</script>\n`;

test("beforeDestroy and destroyed become beforeUnmount and unmounted", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  beforeDestroy() {},\n  destroyed() {},\n};\n`));
  assert.match(out, /beforeUnmount\(\) \{\},\n  unmounted\(\) \{\},/);
});

test("an object data becomes a data function", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  data: { n: 0 },\n};\n`));
  assert.match(out, /data\(\) \{\n?\s*return \{ n: 0 \};?\n?\s*\}|data: \(\) => \(\{ n: 0 \}\)/);
});

test("events a component emits are declared in emits", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  props: ["a"],\n  methods: { f() { this.$emit("change", 1); this.$emit("close"); } },\n};\n`));
  assert.match(out, /props: \["a"\],\n  emits: \["change", "close"\],/);
});

test("a component with a value prop and input event moves its v-model to modelValue", async () => {
  const out = await after("src/Field.vue", sfc(`export default {\n  props: ["value"],\n  methods: { f(e) { this.$emit("input", e.target.value); } },\n};\n`, `<input :value="value" @input="f">`));
  assert.match(out, /:value="modelValue"/);
  assert.match(out, /props: \["modelValue"\]/);
  assert.match(out, /this\.\$emit\("update:modelValue", e\.target\.value\)/);
});

test("local filters become methods", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  filters: { upper(s) { return s.toUpperCase(); } },\n};\n`, `<div>{{ name | upper }}</div>`));
  assert.match(out, /\{\{ upper\(name\) \}\}/);
  assert.match(out, /methods: \{ upper\(s\)/);
});

test("async components become defineAsyncComponent", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  components: { Chart: () => import("./Chart.vue") },\n};\n`));
  assert.match(out, /Chart: defineAsyncComponent\(\(\) => import\("\.\/Chart\.vue"\)\)/);
  assert.match(out, /import \{ defineAsyncComponent \} from "vue";/);
});

test("custom directive hooks take Vue 3's names", async () => {
  const out = await after("src/focus.js", `export default {\n  bind(el) {},\n  inserted(el) { el.focus(); },\n  componentUpdated(el) {},\n  unbind(el) {},\n};\n`);
  assert.equal(out, `export default {\n  beforeMount(el) {},\n  mounted(el) { el.focus(); },\n  updated(el) {},\n  unmounted(el) {},\n};\n`);
});

test("watchers on arrays get deep: true", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  data() { return { items: [] }; },\n  watch: { items() {} },\n};\n`));
  assert.match(out, /items: \{ handler\(\) \{\}, deep: true \}|items: \{\s*handler\(\) \{\},\s*deep: true/);
});

test("$scopedSlots becomes $slots and $listeners becomes $attrs", async () => {
  const out = await after("src/A.vue", sfc(`export default {\n  methods: { f() { return [this.$scopedSlots.default, this.$listeners]; } },\n};\n`));
  assert.match(out, /this\.\$slots\.default, this\.\$attrs/);
});

test("a render function imports h instead of taking it", async () => {
  const out = await after("src/A.js", `export default {\n  render(h) {\n    return h("div", { class: "a", attrs: { id: "x" }, on: { click: this.f } }, "hi");\n  },\n};\n`);
  assert.match(out, /import \{ h \} from "vue";/);
  assert.match(out, /render\(\) \{/);
  assert.match(out, /h\("div", \{ class: "a", id: "x", onClick: this\.f \}, "hi"\)/);
});

test("code still using the Vue constructor keeps its import and is left for a person", async () => {
  const r = await migrate({ "src/a.js": `import Vue from "vue";\nexport const C = Vue.compile("<div/>");\n` });
  assert.match(r.manual.join("\n"), /src\/a\.js:\d+: /);
});

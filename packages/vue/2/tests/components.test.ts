import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const kinds = `return findComponents(root).map((c) => [c.kind, c.name]);`;
const script = (body: string) => `<template><div /></template>\n<script>\n${body}\n</script>\n`;

test("a .vue file's default export object is its component", async () => {
  assert.deepEqual(await read(kinds, { "A.vue": script(`export default { name: "Card" }`) }), [["sfc", "Card"]]);
});

test("a .vue file's default export wrapped in Vue.extend or defineComponent is its component", async () => {
  const out = await read(kinds, {
    "A.vue": script(`import Vue from "vue";\nexport default Vue.extend({ name: "Card" })`),
    "B.vue": script(`import { defineComponent } from "vue";\nexport default defineComponent({ name: "Row" })`),
  }, { on: "B.vue" });
  assert.deepEqual(out, [["sfc", "Row"]]);
});

test("Vue.component registers a global component under its name", async () => {
  const out = await read(kinds, { "main.js": `import Vue from "vue";\nVue.component("todo-item", { props: ["todo"] });\n` });
  assert.deepEqual(out, [["global", "todo-item"]]);
});

test("new Vue is a root instance", async () => {
  const out = await read(kinds, { "main.js": `import Vue from "vue";\nnew Vue({ el: "#app" });\n` });
  assert.deepEqual(out, [["root", null]]);
});

test("Vue.extend outside a .vue file is a component", async () => {
  const out = await read(kinds, { "a.js": `import Vue from "vue";\nexport const Base = Vue.extend({ name: "Base" });\n` });
  assert.deepEqual(out, [["extend", "Base"]]);
});

test("an object in a components option is an inline component", async () => {
  const out = await read(kinds, { "A.vue": script(`export default { name: "A", components: { Inner: { name: "Inner", template: "<p/>" } } }`) });
  assert.deepEqual(out, [["sfc", "A"], ["inline", "Inner"]]);
});

test("a Vue a file doesn't import is not Vue", async () => {
  const out = await read(kinds, { "a.js": `const Vue = window.Vue;\nnew Vue({ el: "#app" });\nVue.component("x", {});\n` });
  assert.deepEqual(out, []);
});

test("Vue required with require() is Vue", async () => {
  const out = await read(kinds, { "a.js": `const Vue = require("vue");\nnew Vue({ el: "#app" });\n` });
  assert.deepEqual(out, [["root", null]]);
});

test("componentOf finds the component a node is in", async () => {
  const out = await read(
    `const s = sfcOf(root); const node = s.script.node.find({ rule: { kind: "string", regex: "inner" } }); return componentOf(node).name;`,
    { "A.vue": script(`export default { name: "A", components: { Inner: { name: "Inner", data: () => ({ x: "inner" }) } } }`) },
  );
  assert.equal(out, "Inner");
});

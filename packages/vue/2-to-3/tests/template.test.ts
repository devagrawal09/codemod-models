import { test } from "node:test";
import assert from "node:assert/strict";

import { after } from "./harness.ts";

const sfc = (template: string, script = "export default {};\n") => `<template>\n  ${template}\n</template>\n\n<script>\n${script}</script>\n`;

test("a global filter in a template becomes a $filters call", async () => {
  const out = await after("src/A.vue", sfc(`<span>{{ when | date("short") }}</span>`));
  assert.match(out, /\{\{ \$filters\.date\(when, "short"\) \}\}/);
});

test(".sync becomes v-model with an argument", async () => {
  const out = await after("src/A.vue", sfc(`<Dialog :visible.sync="open" />`));
  assert.match(out, /v-model:visible="open"/);
});

test("v-model on a component whose v-model moved keeps working", async () => {
  const out = await after("src/A.vue", sfc(`<Field :value="name" @input="name = $event" />`, `import Field from "./Field.vue";\nexport default { components: { Field } };\n`), { "src/Field.vue": { prop: "value", event: "input" } });
  assert.match(out, /:modelValue="name" @update:modelValue="name = \$event"/);
});

test(".native is dropped", async () => {
  const out = await after("src/A.vue", sfc(`<Card @click.native="go" />`));
  assert.match(out, /<Card @click="go" \/>/);
});

test("key codes become key names", async () => {
  const out = await after("src/A.vue", sfc(`<input @keyup.13="send" @keydown.27="close">`));
  assert.match(out, /@keyup\.enter="send" @keydown\.esc="close"/);
});

test("@hook: events become @vue: events", async () => {
  const out = await after("src/A.vue", sfc(`<Chart @hook:mounted="ready" />`));
  assert.match(out, /@vue:mounted="ready"/);
});

test('v-on="$listeners" is removed: listeners come with $attrs', async () => {
  const out = await after("src/A.vue", sfc(`<input v-bind="$attrs" v-on="$listeners">`));
  assert.match(out, /<input v-bind="\$attrs">/);
});

test("slot and slot-scope on a template become v-slot shorthand", async () => {
  const out = await after("src/A.vue", sfc(`<List><template slot="item" slot-scope="{ row }">{{ row.name }}</template></List>`));
  assert.match(out, /<template #item="\{ row \}">/);
});

test("slot on an element is wrapped in a template", async () => {
  const out = await after("src/A.vue", sfc(`<Card><h1 slot="header">Hi</h1></Card>`));
  assert.match(out, /<Card><template #header><h1>Hi<\/h1><\/template><\/Card>/);
});

test("v-if on a v-for element moves to a wrapping template", async () => {
  const out = await after("src/A.vue", sfc(`<li v-for="item in items" :key="item.id" v-if="item.visible">{{ item.name }}</li>`));
  assert.match(out, /<template v-for="item in items" :key="item\.id">\n    <li v-if="item\.visible">\{\{ item\.name \}\}<\/li>\n  <\/template>/);
});

test("a key on a v-for template's child moves to the template", async () => {
  const out = await after("src/A.vue", sfc(`<template v-for="item in items"><li :key="item.id">{{ item }}</li></template>`));
  assert.match(out, /<template v-for="item in items" :key="item\.id"><li>/);
});

test('v-bind="obj" moves first so explicit attributes still win', async () => {
  const out = await after("src/A.vue", sfc(`<input id="a" v-bind="extra">`));
  assert.match(out, /<input v-bind="extra" id="a">/);
});

test("is on a native element gets the vue: prefix", async () => {
  const out = await after("src/A.vue", sfc(`<table><tr is="row-item"></tr></table>`));
  assert.match(out, /<tr is="vue:row-item">/);
});

test("transition classes take Vue 3's names", async () => {
  const out = await after("src/A.vue", `<template>\n  <transition enter-class="a" leave-class="b"><p /></transition>\n</template>\n\n<style>\n.fade-enter, .fade-leave-to { opacity: 0; }\n</style>\n`);
  assert.match(out, /enter-from-class="a" leave-from-class="b"/);
  assert.match(out, /\.fade-enter-from, \.fade-leave-to/);
});

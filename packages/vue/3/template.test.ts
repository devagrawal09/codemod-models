import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const tpl = (body: string) => `<template>\n${body}\n</template>\n`;

test("v-model gives its argument and modifiers", async () => {
  const out = await read(`return findModelBindings(root).map((b) => [b.prop, b.modifiers, b.node.text(), b.onComponent]);`, {
    "A.vue": tpl(`  <div><input v-model.trim="q"><Dialog v-model:visible="open" v-model.capitalize="name" /></div>`),
  });
  assert.deepEqual(out, [[null, ["trim"], "q", false], ["visible", [], "open", true], [null, ["capitalize"], "name", true]]);
});

test("slots are found with their names and props", async () => {
  const out = await read(`return findSlotUses(root).map((s) => [s.name, s.props]);`, {
    "A.vue": tpl(`  <List>\n    <template #item="{ item }">{{ item }}</template>\n    <template v-slot:[dyn]>x</template>\n  </List>`),
  });
  assert.deepEqual(out, [["item", "{ item }"], [null, null]]);
});

test("a | in an interpolation is bitwise or, not a filter", async () => {
  const out = await read(`return findInterpolations(root).map((i) => i.node.kind());`, { "A.vue": tpl(`  <p>{{ a | b }}</p>`) });
  assert.deepEqual(out, ["binary_expression"]);
});

test("Teleport and Suspense are built in, not components", async () => {
  const out = await read(`return findComponentUses(root).map((e) => e.tag);`, {
    "A.vue": tpl(`  <div><Teleport to="body"><Modal /></Teleport><Suspense><Page /></Suspense></div>`),
  });
  assert.deepEqual(out, ["Modal", "Page"]);
});

test("listeners give their event and modifiers", async () => {
  const out = await read(`return findListeners(root).map((l) => [l.event, l.modifiers, l.onComponent]);`, {
    "A.vue": tpl(`  <Btn @click.once="a" @keyup.enter="b" />`),
  });
  assert.deepEqual(out, [["click", ["once"], true], ["keyup", ["enter"], true]]);
});

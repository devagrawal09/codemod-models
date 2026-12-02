import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const tpl = (body: string) => `<template>\n${body}\n</template>\n`;

test("directives give name, argument, modifiers and parsed value", async () => {
  const out = await read(`return findDirectives(root).map((d) => [d.name, d.arg, d.modifiers, d.node && d.node.kind()]);`, {
    "A.vue": tpl(`  <form @submit.prevent="save()" :class="{ a: x }" v-if="ok"><input v-model.trim="name"></form>`),
  });
  assert.deepEqual(out, [
    ["on", "submit", ["prevent"], "program"],
    ["bind", "class", [], "object"],
    ["if", null, [], "identifier"],
    ["model", null, ["trim"], "identifier"],
  ]);
});

test("v-for's value parses to its alias and source", async () => {
  const out = await read(`const [d] = findDirectives(root, "for"); return [d.node.field("parameters").text(), d.node.field("body").text()];`, {
    "A.vue": tpl(`  <li v-for="(item, i) in items" :key="i">{{ item }}</li>`),
  });
  assert.deepEqual(out, ["(item, i)", "(items\n)"]);
});

test("a dynamic argument is kept with its brackets", async () => {
  const out = await read(`return findDirectives(root).map((d) => [d.arg, d.dynamicArg]);`, { "A.vue": tpl(`  <a :[attr]="v" @[event]="go"></a>`) });
  assert.deepEqual(out, [["[attr]", true], ["[event]", true]]);
});

test("filters in interpolations and v-bind give their name, input and arguments", async () => {
  const out = await read(`return findFilterUses(root).map((f) => [f.name, f.inputNode.text(), f.argNodes.map((a) => a.text()), f.in]);`, {
    "A.vue": tpl(`  <p :title="date | format('LL')">{{ price | currency | round(2) }} {{ a || b }}</p>`),
  });
  assert.deepEqual(out, [
    ["currency", "price", [], "interpolation"],
    ["round", "price | currency", ["2"], "interpolation"],
    ["format", "date", ["'LL'"], "bind"],
  ]);
});

test("component uses are tags that aren't HTML, SVG or built in", async () => {
  const out = await read(`return findComponentUses(root).map((e) => e.tag);`, {
    "A.vue": tpl(`  <div><router-link to="/">x</router-link><MyCard /><svg><path d="" /></svg><transition><span /></transition></div>`),
  });
  assert.deepEqual(out, ["router-link", "MyCard"]);
});

test("slots in the slot and slot-scope attribute syntax are found", async () => {
  const out = await read(`return findSlotUses(root).map((s) => [s.syntax, s.name, s.props, s.element.tag]);`, {
    "A.vue": tpl(`  <List>\n    <template slot="item" slot-scope="{ item }">{{ item }}</template>\n    <p slot="footer">end</p>\n  </List>`),
  });
  assert.deepEqual(out, [["attributes", "item", "{ item }", "template"], ["attributes", "footer", null, "p"]]);
});

test("slots in the v-slot syntax are found with their props", async () => {
  const out = await read(`return findSlotUses(root).map((s) => [s.syntax, s.name, s.props]);`, {
    "A.vue": tpl(`  <List>\n    <template #item="{ item }">{{ item }}</template>\n    <template v-slot>x</template>\n  </List>`),
  });
  assert.deepEqual(out, [["v-slot", "item", "{ item }"], ["v-slot", "default", null]]);
});

test("v-model and .sync are two-way bindings, on components or native inputs", async () => {
  const out = await read(`return findTwoWayBindings(root).map((b) => [b.kind, b.prop, b.node.text(), b.onComponent]);`, {
    "A.vue": tpl(`  <div><input v-model="q"><Dialog :visible.sync="open" v-model="form" /></div>`),
  });
  assert.deepEqual(out, [["model", null, "q", false], ["sync", "visible", "open", true], ["model", null, "form", true]]);
});

test("listeners give their event and modifiers, and whether they are on a component", async () => {
  const out = await read(`return findListeners(root).map((l) => [l.event, l.modifiers, l.onComponent]);`, {
    "A.vue": tpl(`  <div @click="a"><Btn @click.native="b" @keyup.13="c" /></div>`),
  });
  assert.deepEqual(out, [["click", [], false], ["click", ["native"], true], ["keyup", ["13"], true]]);
});

test("a template expression that doesn't parse leaves its node null", async () => {
  const out = await read(`return findDirectives(root).map((d) => d.node);`, { "A.vue": tpl(`  <p :title="a +">x</p>`) });
  assert.deepEqual(out, [null]);
});

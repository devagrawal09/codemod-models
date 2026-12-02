import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

const script = (body: string) => `<template><div /></template>\n<script>\n${body}\n</script>\n`;
const first = (expr: string) => `const [c] = findComponents(root); return ${expr};`;

test("props in the array form are names", async () => {
  const out = await read(first(`findProps(c).map((p) => [p.name, p.required])`), { "A.vue": script(`export default { props: ["title", "size"] }`) });
  assert.deepEqual(out, [["title", false], ["size", false]]);
});

test("props in the object form carry type, required and default", async () => {
  const out = await read(first(`findProps(c).map((p) => [p.name, p.typeNode && p.typeNode.text(), p.required, p.defaultNode && p.defaultNode.text()])`), {
    "A.vue": script(`export default { props: { value: String, size: { type: [Number, String], required: true, default: 1 } } }`),
  });
  assert.deepEqual(out, [["value", "String", false, null], ["size", "[Number, String]", true, "1"]]);
});

test("data keys come from the object data() returns", async () => {
  const out = await read(first(`findData(c).map((d) => d.name)`), { "A.vue": script(`export default { data() { const x = 1; return { a: x, b: [] } } }`) });
  assert.deepEqual(out, ["a", "b"]);
});

test("data as an object (Vue 2 allows it on the root) gives its keys", async () => {
  const out = await read(first(`findData(c).map((d) => d.name)`), { "main.js": `import Vue from "vue";\nnew Vue({ data: { count: 0 } });\n` });
  assert.deepEqual(out, ["count"]);
});

test("computed and methods give their members", async () => {
  const out = await read(first(`[findComputed(c).map((m) => m.name), findMethods(c).map((m) => m.name)]`), {
    "A.vue": script(`export default { computed: { full() { return 1 }, ...mapGetters(["x"]) }, methods: { save() {}, load: () => {} } }`),
  });
  assert.deepEqual(out, [["full"], ["save", "load"]]);
});

test("watchers come from the watch option with deep and immediate", async () => {
  const out = await read(first(`findWatchers(c).map((w) => [w.source, w.deep, w.immediate])`), {
    "A.vue": script(`export default { watch: { items: { handler() {}, deep: true }, "a.b"(v) {}, q: "reload" } }`),
  });
  assert.deepEqual(out, [["items", true, false], ["a.b", false, false], ["q", false, false]]);
});

test("this.$watch calls are watchers too", async () => {
  const out = await read(first(`findWatchers(c).map((w) => [w.source, w.immediate])`), {
    "A.vue": script(`export default { created() { this.$watch("query", this.search, { immediate: true }) } }`),
  });
  assert.deepEqual(out, [["query", true]]);
});

test("lifecycle hooks are found by name", async () => {
  const out = await read(first(`findLifecycleHooks(c).map((h) => h.name)`), {
    "A.vue": script(`export default { name: "A", created() {}, beforeDestroy: function () {}, destroyed: () => {}, methods: { mounted() {} } }`),
  });
  assert.deepEqual(out, ["created", "beforeDestroy", "destroyed"]);
});

test("local components give their import source and whether they load asynchronously", async () => {
  const out = await read(first(`findLocalComponents(c).map((l) => [l.name, l.source, l.async])`), {
    "A.vue": script(`import Card from "./Card.vue";\nexport default { components: { Card, Chart: () => import("./Chart.vue") } }`),
  });
  assert.deepEqual(out, [["Card", "./Card.vue", false], ["Chart", "./Chart.vue", true]]);
});

test("$emit calls give their event names", async () => {
  const out = await read(first(`findEmitCalls(c).map((e) => [e.event, e.argNodes.length])`), {
    "A.vue": script(`export default { methods: { save() { this.$emit("input", 1); this.$emit(EVENT) } } }`),
  });
  assert.deepEqual(out, [["input", 1], [null, 0]]);
});

test("$emit calls in the template are emit calls of the file's component", async () => {
  const out = await read(first(`findEmitCalls(c).map((e) => e.event)`), {
    "A.vue": `<template>\n  <input @input="$emit('input', $event.target.value)">\n</template>\n\n<script>\nexport default { methods: { save() { this.$emit("save") } } };\n</script>\n`,
  });
  assert.deepEqual(out, ["save", "input"]);
});

test("instance members are found through this and through a this alias", async () => {
  const out = await read(first(`findInstanceUses(c).map((u) => u.name)`), {
    "A.vue": script(`export default { mounted() { const vm = this; vm.$on("x", () => {}); setTimeout(() => this.$listeners, 0) } }`),
  });
  assert.deepEqual(out, ["$on", "$listeners"]);
});

test("this in a nested plain function is not the instance", async () => {
  const out = await read(first(`findInstanceUses(c).map((u) => u.name)`), {
    "A.vue": script(`export default { mounted() { list.forEach(function () { this.$emit("x") }) } }`),
  });
  assert.deepEqual(out, []);
});

test("the model option defaults to value and input", async () => {
  const out = await read(`return findComponents(root).map((c) => { const m = modelOf(c); return [m.prop, m.event]; });`, {
    "A.vue": script(`export default { name: "A" }`),
    "B.vue": script(`export default { model: { prop: "checked", event: "change" } }`),
  }, { on: "B.vue" });
  assert.deepEqual(out, [["checked", "change"]]);
});

test("a functional component and its render function's h calls are read", async () => {
  const out = await read(first(`[isFunctional(c), renderOf(c).hNode.text(), renderOf(c).calls.length]`), {
    "A.vue": `<script>\nexport default { functional: true, render(h, ctx) { return h("div", [h("span")]) } }\n</script>\n`,
  });
  assert.deepEqual(out, [true, "h", 2]);
});

test("inject in the object form gives from and default", async () => {
  const out = await read(first(`findInjections(c).map((i) => [i.name, i.from, i.defaultNode && i.defaultNode.text()])`), {
    "A.vue": script(`export default { inject: { theme: { from: "appTheme", default: "light" }, user: "currentUser" } }`),
  });
  assert.deepEqual(out, [["theme", "appTheme", '"light"'], ["user", "currentUser", null]]);
});

test("mixins and extends are listed", async () => {
  const out = await read(first(`findMixins(c).map((m) => m.text())`), { "A.vue": script(`export default { mixins: [a, b], extends: Base }`) });
  assert.deepEqual(out, ["a", "b", "Base"]);
});

test("custom directives are read globally and locally with their hooks", async () => {
  const out = await read(`return findDirectiveDefinitions(root).map((d) => [d.name, d.scope, d.hooks.map((h) => h.name)]);`, {
    "main.js": `import Vue from "vue";\nVue.directive("focus", { inserted(el) { el.focus() }, unbind() {} });\nexport default { directives: { tip: { bind() {} } } };\nVue.extend({ directives: { color: (el, b) => {} } });\n`,
  });
  assert.deepEqual(out, [["focus", "global", ["inserted", "unbind"]], ["color", "local", []]]);
});

import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

test("a router-link's props are read, static and bound", async () => {
  const props = await read(
    `return findRouterLinks(root).map((l) => Object.values(l.props).map((p) => p.name + "=" + (p.bound ? ":" + p.node.text() : p.value)))`,
    { "src/A.vue": `<template><router-link :to="{ name: 'home' }" tag="li" active-class="on" exact event="dblclick" replace>Home</router-link></template>\n` },
  );
  assert.deepEqual(props, [["to=:{ name: 'home' }", "tag=li", "active-class=on", "exact=", "event=dblclick", "replace="]]);
});

test("RouterLink in PascalCase and camelCase props count too", async () => {
  const props = await read(`return findRouterLinks(root).map((l) => [l.tag, l.to, Object.keys(l.props)])`, {
    "src/A.vue": `<template><RouterLink to="/a" exactActiveClass="x" /></template>\n`,
  });
  assert.deepEqual(props, [["RouterLink", "/a", ["to", "exact-active-class"]]]);
});

test("a link's scoped slot and inner anchor are read", async () => {
  const links = await read(`return findRouterLinks(root).map((l) => [!!l.slot, l.anchor?.tag ?? null])`, {
    "src/A.vue": `<template><div><router-link to="/a" v-slot="{ navigate }"><b @click="navigate">a</b></router-link><router-link to="/b" tag="li"><a>b</a></router-link></div></template>\n`,
  });
  assert.deepEqual(links, [[true, null], [false, "a"]]);
});

test("a router-view's wrapping transition and keep-alive are read, nearest first", async () => {
  const views = await read(`return findRouterViews(root).map((v) => v.wrappers.map((w) => w.tag))`, {
    "src/App.vue": `<template>\n  <transition name="fade">\n    <keep-alive>\n      <router-view :key="$route.fullPath" />\n    </keep-alive>\n  </transition>\n</template>\n`,
  });
  assert.deepEqual(views, [["keep-alive", "transition"]]);
});

test("a wrapper holding more than the view doesn't count", async () => {
  const views = await read(`return findRouterViews(root).map((v) => v.wrappers.length)`, {
    "src/App.vue": `<template><transition><div><router-view /></div></transition></template>\n`,
  });
  assert.deepEqual(views, [0]);
});

test("a named view and a view with content are read", async () => {
  const views = await read(`return findRouterViews(root).map((v) => [v.name, v.hasContent])`, {
    "src/App.vue": `<template><div><router-view name="side" /><router-view><p>for the slot</p></router-view></div></template>\n`,
  });
  assert.deepEqual(views, [["side", false], [null, true]]);
});

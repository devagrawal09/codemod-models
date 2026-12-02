import { test } from "node:test";
import assert from "node:assert/strict";

import { read, rewrite } from "./harness.ts";

const js = (body: string, source: string) => rewrite(body, { "src/a.js": source });

test("replaceWithCreateRouter wraps the options in createRouter and imports it", async () => {
  const out = await js(
    `const call = root.find({ rule: { kind: "call_expression" } }); commitChanges(replaceWithCreateRouter(call, call.field("arguments").child(1)));`,
    `export default make({ routes: [] });\n`,
  );
  assert.equal(out, `import { createRouter } from "vue-router";\nexport default createRouter({ routes: [] });\n`);
});

const histories: [string, string, string][] = [
  ["web", `"/app/"`, `createWebHistory("/app/")`],
  ["hash", "", `createWebHashHistory()`],
  ["memory", "", `createMemoryHistory()`],
];
for (const [kind, base, expected] of histories) {
  test(`buildHistory("${kind}") writes ${expected}`, async () => {
    const out = await js(
      `const object = root.find({ rule: { kind: "object" } }); const h = buildHistory(object, ${JSON.stringify(kind)}, ${JSON.stringify(base)}); commitChanges([...h.edits, addOption(object, "history", h.code)]);`,
      `export const options = { routes: [] };\n`,
    );
    assert.equal(out.split("\n")[1], `export const options = { history: ${expected}, routes: [] };`);
  });
}

test("replaceWithIsReady chains the callbacks given", async () => {
  const out = await js(
    `const call = root.find({ rule: { kind: "call_expression" } }); const [cb, err] = call.field("arguments").children().filter((c) => c.isNamed()); commitChanges(replaceWithIsReady(call, call.field("function").field("object"), cb, err));`,
    `router.whenReady(start, fail);\n`,
  );
  assert.equal(out, `router.isReady().then(start).catch(fail);\n`);
});

test("replaceWithAddRouteLoop adds each route", async () => {
  const out = await js(
    `const call = root.find({ rule: { kind: "call_expression" } }); commitChanges(replaceWithAddRouteLoop(call, call.field("function").field("object"), call.field("arguments").child(1)));`,
    `router.addMany(extra);\n`,
  );
  assert.equal(out, `extra.forEach((route) => router.addRoute(route));\n`);
});

test("matchedComponents reads the current route's matched records", async () => {
  const out = await js(
    `const call = root.find({ rule: { kind: "call_expression" } }); commitChanges([replace(call, matchedComponents(call.field("function").field("object")))]);`,
    `const c = router.components();\n`,
  );
  assert.equal(out, `const c = router.currentRoute.value.matched.flatMap((record) => Object.values(record.components ?? {}));\n`);
});

test("catchAllPath is a repeatable pathMatch param", async () => {
  assert.equal(await read(`return catchAllPath()`, { "src/a.js": "x;\n" }), "/:pathMatch(.*)*");
});

const LINK = `<template>\n  <RouterLink to="/a" class="item" tag-like="1">A</RouterLink>\n</template>\n`;

test("renderLinkAs renders the link's element through custom and v-slot", async () => {
  const out = await rewrite(
    `const [link] = findRouterLinks(root); const moved = link.element.attrs.filter((a) => a.name !== "to"); commitChanges(spliceEdits(root, renderLinkAs(link.element, { as: "li", attrs: moved.map((a) => a.name + '="' + a.value + '"'), removeAttrs: moved })));`,
    { "src/A.vue": LINK },
  );
  assert.equal(out, `<template>\n  <RouterLink to="/a" custom v-slot="{ navigate, isActive, isExactActive }"><li class="item" tag-like="1" :class="{ 'router-link-active': isActive, 'router-link-exact-active': isExactActive }" @click="navigate" @keypress.enter="navigate" role="link">A</li></RouterLink>\n</template>\n`);
});

test("renderLinkAs gives an inner anchor the href and the listener", async () => {
  const out = await rewrite(
    `const [link] = findRouterLinks(root); commitChanges(spliceEdits(root, renderLinkAs(link.element, { as: "li", classes: { active: "on", exactActive: null }, anchor: link.anchor })));`,
    { "src/A.vue": `<template><RouterLink to="/a"><a>A</a></RouterLink></template>\n` },
  );
  assert.equal(out, `<template><RouterLink to="/a" custom v-slot="{ href, navigate, isActive }"><li :class="{ on: isActive }"><a :href="href" @click="navigate">A</a></li></RouterLink></template>\n`);
});

test("slotRouterView moves the wrappers inside the view's slot and the view's key onto the component", async () => {
  const out = await rewrite(
    `const [view] = findRouterViews(root); commitChanges(spliceEdits(root, slotRouterView(view.element, view.wrappers)));`,
    { "src/App.vue": `<template>\n  <transition name="fade">\n    <router-view :key="$route.fullPath" />\n  </transition>\n</template>\n` },
  );
  assert.equal(out, `<template>\n  <router-view v-slot="{ Component }">\n    <transition name="fade">\n      <component :is="Component" :key="$route.fullPath" />\n    </transition>\n  </router-view>\n</template>\n`);
});

test("slotRouterView passes the view's content to the component's slot", async () => {
  const out = await rewrite(
    `const [view] = findRouterViews(root); commitChanges(spliceEdits(root, slotRouterView(view.element)));`,
    { "src/App.vue": `<template><router-view name="main"><p>hi</p></router-view></template>\n` },
  );
  assert.equal(out, `<template><router-view name="main" v-slot="{ Component }"><component :is="Component"><p>hi</p></component></router-view></template>\n`);
});

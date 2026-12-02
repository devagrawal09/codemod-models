import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, read } from "./harness.ts";

const SFC = `<template><div /></template>\n<script>\nexport default { name: "A" }\n</script>\n`;
const names = `return findComponents(root).map((c) => c.name);`;

test("a file whose package.json declares Vue 2 is read", async () => {
  assert.deepEqual(await read(names, { "A.vue": SFC }), ["A"]);
});

test("a file whose package.json declares Vue 2 throws, naming the file and the range", async () => {
  const message = await failure(names, { "package.json": JSON.stringify({ dependencies: { vue: "^2.7.16" } }), "A.vue": SFC }, { on: "A.vue" });
  assert.match(message, /A\.vue: this model reads Vue 3, but package\.json declares vue \^2\.7\.16/);
});

test("a file with no package.json declaring vue throws", async () => {
  const message = await failure(names, { "package.json": "{}", "A.vue": SFC }, { on: "A.vue" });
  assert.match(message, /no package\.json declares vue/);
});

test("checkVersion: false reads a file of any version", async () => {
  const out = await read(names, { "package.json": "{}", "A.vue": SFC }, { on: "A.vue", options: "{ checkVersion: false }" });
  assert.deepEqual(out, ["A"]);
});

test("an unknown option throws", async () => {
  const message = await failure(`return 1;`, { "a.js": "" }, { options: "{ checkVersions: false }" });
  assert.match(message, /vue\(\): unknown option `checkVersions`/);
});

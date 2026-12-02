import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, read } from "./harness.ts";

const file = { "store.js": `import Vuex from "vuex";\nexport default new Vuex.Store({});\n` };

test("a file whose package declares another vuex major is refused, naming the file and the range", async () => {
  const error = await failure(`return findStores(root).length;`, { "package.json": JSON.stringify({ dependencies: { vuex: "^4.1.0" } }), ...file }, { on: "store.js" });
  assert.match(error, /store\.js: package\.json declares vuex \^4\.1\.0; vuex\(\) reads Vuex 3/);
});

test("checkVersion: false reads a file on another major", async () => {
  const value = await read(`return findStores(root).length;`, { "package.json": JSON.stringify({ dependencies: { vuex: "^4.1.0" } }), ...file }, { on: "store.js", options: "{ checkVersion: false }" });
  assert.equal(value, 1);
});

test("an unknown option is refused", async () => {
  const error = await failure(`return 1;`, file, { options: "{ strict: true }" });
  assert.match(error, /unknown option "strict"/);
});

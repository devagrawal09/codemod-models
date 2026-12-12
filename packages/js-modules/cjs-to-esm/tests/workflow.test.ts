/** What the workflow adds to Dot's: "type": "module", its output, and the deliberate differences in GAPS.md. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { convert, workflow } from "./helpers.ts";

test('sets "type": "module" where every .js file is ESM and nothing was flagged; reports what it did', async () => {
  const input = {
    "package.json": `{\n  "name": "app",\n  "main": "index.js"\n}\n`,
    "index.js": `const path = require("node:path");\nmodule.exports = path.sep;\n`,
    "lib.js": `exports.answer = 42;\n`,
    "scripts/build.cjs": `require("fs");\n`,
    "packages/old/package.json": `{ "name": "old" }\n`,
    "packages/old/a.js": `module.exports = this;\n`,
  };
  const { tree, output } = await workflow(input);
  assert.equal(tree["package.json"], `{\n  "type": "module",\n  "name": "app",\n  "main": "index.js"\n}\n`);
  assert.equal(tree["index.js"], `import path from "node:path";\nexport default path.sep;\n`);
  assert.equal(tree["lib.js"], `export const answer = 42;\n`);
  assert.equal(tree["packages/old/package.json"], input["packages/old/package.json"]);
  assert.deepEqual(output, {
    converted: ["index.js", "lib.js"],
    callers: [],
    leftForYou: [{ file: "packages/old/a.js", reason: "top-level-this" }],
    packages: ["package.json"],
  });
  assert.deepEqual((await workflow(tree)).tree, tree, "a second run changes nothing");
});

test('leaves "type" alone when a .js file stays CommonJS, a caller was flagged, TypeScript is there, or it has a "type"', async () => {
  const cases: Record<string, string>[] = [
    { "package.json": `{ "name": "a" }\n`, "a.js": `module.exports = 1;\n`, "b.js": `module.exports = this;\n` },
    { "package.json": `{ "name": "a" }\n`, "a.js": `module.exports = 1;\n`, "b.cjs": `const a = require("./a.js");\n` },
    { "package.json": `{ "name": "a" }\n`, "a.js": `module.exports = 1;\n`, "src/b.ts": `export const b = 1;\n` },
    { "package.json": `{ "name": "a", "type": "commonjs" }\n`, "a.js": `module.exports = 1;\n` },
  ];
  for (const input of cases) {
    const { tree } = await workflow(input);
    assert.equal(tree["package.json"], input["package.json"]);
    assert.equal(tree["a.js"], `export default 1;\n`);
  }
});

test("__filename gets a shim too (Dot leaves the file)", async () => {
  const { text, converted } = await convert(`const path = require("path");\nmodule.exports = { file: __filename, dir: path.dirname(__dirname) };\n`);
  assert.equal(converted, true);
  assert.equal(text, `import { dirname as __cjsDirname } from "node:path";
import { fileURLToPath as __cjsFileURLToPath } from "node:url";
const __filename = __cjsFileURLToPath(import.meta.url);
const __dirname = __cjsDirname(__cjsFileURLToPath(import.meta.url));
import path from "path";
export default { file: __filename, dir: path.dirname(__dirname) };
`);
});

test("this in a class, or in a strict file's function, doesn't block the move (Dot blocks any this)", async () => {
  const inClass = await convert(`class A { get() { return this.x; } }\nmodule.exports = A;\n`);
  assert.equal(inClass.text, `class A { get() { return this.x; } }\nexport default A;\n`);
  const strict = await convert(`"use strict";\nfunction f() { return this; }\nmodule.exports = f;\n`);
  assert.equal(strict.text, `"use strict";\nfunction f() { return this; }\nexport default f;\n`);
  const sloppy = await convert(`function f() { return this; }\nmodule.exports = f;\n`);
  assert.deepEqual([sloppy.converted, sloppy.reason], [false, "sloppy-this"]);
});

test("string-keyed exports move; __dirname reads move in any position (Dot leaves both)", async () => {
  const { text } = await convert(`let d;\nd = __dirname;\nexports["answer"] = d;\n`);
  assert.equal(text, `import { dirname as __cjsDirname } from "node:path";
import { fileURLToPath as __cjsFileURLToPath } from "node:url";
const __dirname = __cjsDirname(__cjsFileURLToPath(import.meta.url));
let d;
d = __dirname;
export const answer = d;
`);
});

test("why a file stays: the reason", async () => {
  const rows = [];
  for (const source of [
    `const x = require(name);\nmodule.exports = x;\n`,
    `console.log(1);\nconst x = require("x");\nmodule.exports = x;\n`,
    `exports[k] = 1;\n`,
    `module.exports = 1;\nexports.a = 2;\n`,
    `exports.a = 1;\nexports.a = 2;\n`,
    `if (require.main === module) run();\n`,
    `function f(__dirname) { return __dirname; }\nmodule.exports = f;\n`,
    `module.exports = arguments.length;\n`,
  ]) {
    const { converted, reason } = await convert(source);
    rows.push([converted, reason]);
  }
  assert.deepEqual(rows, [
    [false, "unmoved-require"],
    [false, "unmoved-require"],
    [false, "unmoved-export"],
    [false, "default-and-named"],
    [false, "export-reassigned"],
    [false, "unmoved-require"],
    [false, "dirname-use"],
    [false, "unsafe-name:arguments"],
  ]);
});

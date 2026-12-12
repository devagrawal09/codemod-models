/** ESM imports and exports, module kinds, specifier resolution, hazards and cycles. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { query } from "./helpers.ts";

test("imports: static, side-effect, dynamic, re-export, type-only, attributes", async () => {
  const source = `import fs, { readFile as rf, join } from "node:fs";
import * as ns from "./ns.js";
import "./side";
import type { T } from "./types";
import data from "./data.json" with { type: "json" };
export { x } from "../x.mjs";
export * from "pkg";
const later = await import("./later.js");
const dynamic = import(name);
`;
  const rows = await query({ "src/a.ts": source }, "src/a.ts", `return m.findImports(root).map((i) => [i.form, i.specifier, i.specifierKind, i.extension, i.default, i.namespace, i.named, i.typeOnly, !!i.attributes]);`);
  assert.deepEqual(rows, [
    ["static", "node:fs", "builtin", null, "fs", null, [{ imported: "readFile", local: "rf" }, { imported: "join", local: "join" }], false, false],
    ["static", "./ns.js", "relative", true, null, "ns", [], false, false],
    ["side-effect", "./side", "relative", false, null, null, [], false, false],
    ["static", "./types", "relative", false, null, null, [{ imported: "T", local: "T" }], true, false],
    ["static", "./data.json", "relative", true, "data", null, [], false, true],
    ["reexport", "../x.mjs", "relative", true, null, null, [], false, false],
    ["reexport", "pkg", "package", null, null, null, [], false, false],
    ["dynamic", "./later.js", "relative", true, null, null, [], false, false],
    ["dynamic", null, null, null, null, null, [], false, false],
  ]);
});

test("ESM exports", async () => {
  const source = `export const a = 1, b = 2;
export function f() {}
export default class {}
export { a as c, b };
export * from "./all.js";
`;
  const rows = await query({ "a.mjs": source }, "a.mjs", `return m.findEsmExports(root).map((e) => [e.names, e.from]);`);
  assert.deepEqual(rows, [[["a", "b"], null], [["f"], null], [["default"], null], [["c", "b"], null], [[], "./all.js"]]);
});

test("module kind: extension, package.json type, syntax detection, default; syntax present", async () => {
  const target = {
    "package.json": JSON.stringify({ name: "root" }),
    "cjs/a.js": `module.exports = 1;\n`,
    "esm/package.json": JSON.stringify({ type: "module" }),
    "esm/a.js": `export default 1;\n`,
    "esm/b.cjs": `module.exports = 1;\n`,
    "detect/a.js": `import fs from "node:fs";\n`,
    "mixed/a.js": `import fs from "node:fs";\nmodule.exports = fs;\n`,
    "plain.mjs": `const x = require("x");\n`,
  };
  const rows: any[] = [];
  for (const entry of ["cjs/a.js", "esm/a.js", "esm/b.cjs", "detect/a.js", "mixed/a.js", "plain.mjs"]) {
    rows.push(await query(target, entry, `const k = m.moduleKindOf(root, file.path); return [k.kind, k.source, k.packageJson, k.type, k.syntax];`));
  }
  assert.deepEqual(rows, [
    ["commonjs", "default", "package.json", null, { esm: false, commonjs: true }],
    ["esm", "package-type", "esm/package.json", "module", { esm: true, commonjs: false }],
    ["commonjs", "extension", "esm/package.json", "module", { esm: false, commonjs: true }],
    ["esm", "syntax-detection", "package.json", null, { esm: true, commonjs: false }],
    ["commonjs", "default", "package.json", null, { esm: true, commonjs: true }],
    ["esm", "extension", "package.json", null, { esm: false, commonjs: true }],
  ]);
});

test("relative specifiers: how require resolves them and what ESM needs instead", async () => {
  const target = {
    "src/a.js": "",
    "src/fn.js": "",
    "src/pkg.json": "{}",
    "src/pkg/index.js": "",
    "src/lib/index.js": "",
    "src/main/package.json": JSON.stringify({ main: "lib/entry" }),
    "src/main/lib/entry.js": "",
    "index.js": "",
  };
  const rows = await query(target, "src/a.js", `return ["./fn.js", "./fn", "./pkg", "./lib", "./lib/", "./main", "..", "../", "./missing", "fs"].map((s) => {
    const r = m.resolveRequire(file.path, s);
    return [s, r ? r.path : null, r ? r.via : null, m.esmSpecifier(file.path, s), m.resolveImport(file.path, s)?.path ?? null];
  });`);
  assert.deepEqual(rows, [
    ["./fn.js", "src/fn.js", "exact", "./fn.js", "src/fn.js"],
    ["./fn", "src/fn.js", "extension", "./fn.js", null],
    ["./pkg", "src/pkg.json", "extension", "./pkg.json", null],
    ["./lib", "src/lib/index.js", "directory-index", "./lib/index.js", null],
    ["./lib/", "src/lib/index.js", "directory-index", "./lib/index.js", null],
    ["./main", "src/main/lib/entry.js", "directory-main", "./main/lib/entry.js", null],
    ["..", "index.js", "directory-index", "../index.js", null],
    ["../", "index.js", "directory-index", "../index.js", null],
    ["./missing", null, null, null, null],
    ["fs", null, null, null, null],
  ]);
});

test("hazards: what stands between a CommonJS file and ESM", async () => {
  const source = `import x from "./x.js";
const fs = require("fs");
console.log(this);
const data = require("./data.json");
const dyn = require(name);
if (flag) require("./maybe.js");
function lazy() { return require("./lazy.js"); }
const where = require.resolve("./x");
delete require.cache[where];
if (require.main === module) run();
console.log(module.id, exports.x);
exports[key] = 1;
exports.a = 1;
exports.a = 2;
module.exports = {};
function f() { exports.b = 1; return this; }
__dirname = "/";
with (obj) {}
`;
  const rows = await query({ "a.js": source }, "a.js", `return m.findHazards(root).map((h) => [h.kind, h.line]);`);
  assert.deepEqual(rows, [
    ["mixed-syntax", 1],
    ["top-level-this", 3],
    ["late-require", 4],
    ["json-require", 4],
    ["dynamic-require", 5],
    ["conditional-require", 6],
    ["nested-require", 7],
    ["require-resolve", 8],
    ["require-cache", 9],
    ["require-main", 10],
    ["module-value", 10],
    ["module-member", 11],
    ["exports-read", 11],
    ["computed-export", 12],
    ["export-reassigned", 13],
    ["export-reassigned", 14],
    ["default-and-named", 15],
    ["nested-export", 16],
    ["sloppy-this", 16],
    ["dirname-write", 17],
    ["with-statement", 18],
  ]);
});

test("a strict file's plain functions may use this; late requires", async () => {
  const source = `"use strict";
setup();
const late = require("late");
function f() { return this; }
`;
  const rows = await query({ "a.js": source }, "a.js", `return [m.isStrict(root), m.findHazards(root).map((h) => [h.kind, h.line])];`);
  assert.deepEqual(rows, [true, [["late-require", 3]]]);
});

test("cycles among relative requires and imports", async () => {
  const target = {
    "a.js": `const b = require("./b");\n`,
    "b.js": `const c = require("./c.js");\n`,
    "c.mjs": "",
    "c.js": `import a from "./a.js";\n`,
    "d.js": `require("./d");\n`,
    "e.js": `require("./a");\n`,
  };
  const cycles = await query(target, "a.js", `return m.findCycles(["a.js", "b.js", "c.js", "d.js", "e.js"]);`);
  assert.deepEqual(cycles, [["a.js", "b.js", "c.js"], ["d.js"]]);
});

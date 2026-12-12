/** require() calls, CommonJS exports, wrapper references and __dirname. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { query } from "./helpers.ts";

const requires = `#!/usr/bin/env node
"use strict";
const fs = require("fs");
const { readFile, join: j } = require("node:path");
const { a = 1 } = require("./defaults.js");
require("./side.js");
const data = require("./data.json");
console.log("loaded");
const late = require("late");
if (process.env.X) require("./maybe.cjs");
const lazy = () => require("./lazy");
const dyn = require(name);
const prop = require("./obj").prop;
function local(require) { return require("shadowed"); }
`;

test("require calls: form, static, nested, late, json, destructured names, shadowing", async () => {
  const rows = await query({ "src/a.js": requires }, "src/a.js", `return m.findRequires(root).map((r) => [
    r.specifier, r.form, r.static, r.specifierKind, r.extension, r.json, r.topLevel, r.inFunction, r.late, r.shadowed, r.names, r.declarationKind,
  ]);`);
  assert.deepEqual(rows, [
    ["fs", "binding", true, "builtin", null, false, true, false, false, false, null, "const"],
    ["node:path", "destructured", true, "builtin", null, false, true, false, false, false, [{ imported: "readFile", local: "readFile" }, { imported: "join", local: "j" }], "const"],
    ["./defaults.js", "destructured", true, "relative", true, false, true, false, false, false, null, "const"],
    ["./side.js", "side-effect", true, "relative", true, false, true, false, false, false, null, null],
    ["./data.json", "binding", true, "relative", true, true, true, false, false, false, null, "const"],
    ["late", "binding", true, "package", null, false, true, false, true, false, null, "const"],
    ["./maybe.cjs", "side-effect", true, "relative", true, false, false, false, false, false, null, null],
    ["./lazy", "expression", true, "relative", false, false, false, true, false, false, null, null],
    [null, "binding", false, null, null, false, true, false, true, false, null, "const"],
    ["./obj", "member", true, "relative", false, false, true, false, true, false, null, null],
    ["shadowed", "expression", true, "package", null, false, false, true, false, true, null, null],
  ]);
});

test("require members: resolve, cache, main", async () => {
  const rows = await query({ "a.js": `const p = require.resolve("x");\ndelete require.cache[p];\nif (require.main === module) run();\n` }, "a.js",
    `return m.findRequireMembers(root).map((r) => [r.member, !!r.call, r.shadowed]);`);
  assert.deepEqual(rows, [["resolve", true, false], ["cache", false, false], ["main", false, false]]);
});

const exportsFile = `module.exports = function run() {};
module.exports.ready = true;
exports.count = 1;
exports.count = 2;
exports[process.env.NAME] = 3;
exports["quoted"] = 4;
exports.default = 5;
exports.__esModule = true;
exports.total += 1;
Object.defineProperty(exports, "lazy", { get: () => 1 });
function later() { exports.inner = 6; }
const exports2 = (exports.chained = 7);
`;

test("exports: default, named, computed, reassigned, defined, nested", async () => {
  const rows = await query({ "a.js": exportsFile }, "a.js", `return m.findExportAssignments(root).map((e) => [
    e.form, e.name, e.via, e.operator, e.topLevel, e.reassigned, e.bindable,
  ]);`);
  assert.deepEqual(rows, [
    ["default", "default", "module.exports", "=", true, false, true],
    ["named", "ready", "module.exports", "=", true, false, true],
    ["named", "count", "exports", "=", true, true, true],
    ["named", "count", "exports", "=", true, true, true],
    ["computed", null, "exports", "=", true, false, false],
    ["named", "quoted", "exports", "=", true, false, true],
    ["named", "default", "exports", "=", true, false, false],
    ["named", "__esModule", "exports", "=", true, false, false],
    ["named", "total", "exports", "+=", true, false, true],
    ["define", "lazy", "exports", "=", true, false, true],
    ["named", "inner", "exports", "=", false, false, true],
    ["named", "chained", "exports", "=", false, false, true],
  ]);
});

test("references to require, module and exports, with their roles; keys and members aren't references", async () => {
  const source = `const fs = require("fs");
const r = require;
module.exports = { require: 1, exports: 2 };
console.log(module.id, exports.x, obj.require);
const pass = { module };
function f(exports) { return exports; }
exports.y = 1;
`;
  const rows = await query({ "a.js": source }, "a.js", `return m.findCommonJsReferences(root).map((r) => [r.name, r.role, r.shadowed]);`);
  assert.deepEqual(rows, [
    ["require", "require-call", false],
    ["require", "require-value", false],
    ["module", "module-exports", false],
    ["module", "module-member", false],
    ["exports", "exports-read", false],
    ["module", "module-value", false],
    ["exports", "exports-read", true],
    ["exports", "exports-write", false],
  ]);
});

test("__dirname, __filename and import.meta: access and shadowing", async () => {
  const source = `const here = __dirname;
const o = { __filename };
__dirname = "/tmp";
function f(__dirname) { return __dirname; }
typeof __filename;
const u = import.meta.url;
const d = import.meta.dirname;
const meta = import.meta;
`;
  const rows = await query({ "a.js": source }, "a.js", `return m.findFileMetaUses(root).map((u) => [u.name, u.access, u.shadowed]);`);
  assert.deepEqual(rows, [
    ["__dirname", "read", false],
    ["__filename", "read", false],
    ["__dirname", "write", false],
    ["__dirname", "declare", true],
    ["__dirname", "read", true],
    ["__filename", "other", false],
    ["import.meta.url", "read", false],
    ["import.meta.dirname", "read", false],
    ["import.meta", "read", false],
  ]);
});

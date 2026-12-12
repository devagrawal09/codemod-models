/** Edit helpers: require to import, exports to export, __dirname, extensions. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, query } from "./helpers.ts";

test("removeLoad drops only complete standalone bindings and can retain a boundary", async () => {
  const source = `import d from "direct";
import { keep } from "named";
import /* kept */ c from "commented";
const v = require("ordinary");
const a = require("one"), b = require("two");
const note = require(/* kept */ "commented");
`;
  const out = await edit({ "a.js": source }, "a.js", `return [
    ...m.findImports(root).map((i) => m.removeLoad(i, "module-marker")),
    ...m.findRequires(root).map((r) => m.removeLoad(r, "empty-statement")),
  ];`);
  assert.equal(out, `export {};
import { keep } from "named";
import /* kept */ c from "commented";
;
const a = require("one"), b = require("two");
const note = require(/* kept */ "commented");
`);
});

test("requireToImport: side effect, binding, destructured (module object or named), JSON attribute, new specifier", async () => {
  const source = `require('./side.js');
const fs = require("fs");
const { readFileSync: read, join } = require('node:fs');
const data = require("./data.json");
const lib = require("./lib");
`;
  const out = await edit({ "src/a.js": source, "src/lib/index.js": "" }, "src/a.js", `const names = m.nameAllocator(root);
const [side, fs, destructured, data, lib] = m.findRequires(root);
return [
  m.requireToImport(side),
  m.requireToImport(fs),
  m.requireToImport(destructured, { moduleName: names.fresh("fsModule") }),
  m.requireToImport(data),
  m.requireToImport(lib, { specifier: m.esmSpecifier(file.path, lib.specifier) }),
];`);
  assert.equal(out, `import './side.js';
import fs from "fs";
import fsModule from 'node:fs';
const { readFileSync: read, join } = fsModule;
import data from "./data.json" with { type: "json" };
import lib from "./lib/index.js";
`);
  const named = await query({ "a.js": `const { a, b: c } = require("./x.js");\nconst y = require("y").z;\n` }, "a.js",
    `const [x, y] = m.findRequires(root); return [m.importText(x, { style: "named" }), m.importText(y)];`);
  assert.deepEqual(named, [`import { a, b as c } from "./x.js";`, null]);
});

test("exportToEsm: default (parenthesized function), named, named through a local; none for computed and compound", async () => {
  const source = `module.exports = function self() {};
exports.answer = 42;
module.exports.status = status;
exports[k] = 1;
exports.n += 1;
`;
  const out = await edit({ "a.js": source }, "a.js", `const names = m.nameAllocator(root);
const [d, answer, status, computed, compound] = m.findExportAssignments(root);
return [
  m.exportToEsm(d),
  m.exportToEsm(answer),
  m.exportToEsm(status, { local: names.uses("status") ? names.fresh("__export") : undefined }),
  m.exportToEsm(computed),
  m.exportToEsm(compound),
];`);
  assert.equal(out, `export default (function self() {});
export const answer = 42;
const __export = status;
export { __export as status };
exports[k] = 1;
exports.n += 1;
`);
});

test("__dirname and __filename: a shim from import.meta.url, or import.meta.dirname", async () => {
  const shim = await query({ "a.js": "" }, "a.js", `return m.fileMetaShim({ dirname: true, filename: true, names: { dirname: "pathDirname" } });`);
  assert.equal(shim, `import { dirname as pathDirname } from "node:path";
import { fileURLToPath as fileURLToPath } from "node:url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = pathDirname(fileURLToPath(import.meta.url));
`);
  const out = await edit({ "a.js": `const p = join(__dirname, "x");\nconst o = { __filename };\nfunction f(__dirname) { return __dirname; }\n` }, "a.js",
    `return m.findFileMetaUses(root).map(m.importMetaFor);`);
  assert.equal(out, `const p = join(import.meta.dirname, "x");\nconst o = { __filename: import.meta.filename };\nfunction f(__dirname) { return __dirname; }\n`);
});

test("addExtension: the file require reaches, for imports and requires alike", async () => {
  const target = {
    "src/a.js": `import x from "./x";\nimport y from './dir';\nconst z = require("./z.js");\nimport w from "./missing";\n`,
    "src/x.ts": "",
    "src/x.js": "",
    "src/dir/index.js": "",
    "src/z.js": "",
  };
  const out = await edit(target, "src/a.js", `return [...m.findImports(root), ...m.findRequires(root)].map((i) => (i.source ?? i.argument) && m.addExtension(i.source ?? i.argument));`);
  assert.equal(out, `import x from "./x.js";\nimport y from './dir/index.js';\nconst z = require("./z.js");\nimport w from "./missing";\n`);
});

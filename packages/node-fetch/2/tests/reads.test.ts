import assert from "node:assert/strict";
import { test } from "node:test";
import { query } from "./helpers.ts";

const bindings = `import fetch from "node-fetch";
import f2, { Headers } from "node-fetch";
import * as nf from "node-fetch";
import { Response } from "node-fetch";
import "node-fetch";
import type { RequestInit } from "node-fetch";
export { FetchError } from "node-fetch";
const r1 = require("node-fetch");
const r2 = require("node-fetch").default;
const { Request } = require("node-fetch");
const lazy = import("node-fetch");
`;

test("findBindings lists every way the file reaches node-fetch", async () => {
  const found = await query(bindings, `return nf.findBindings(root).map((b) => [b.form, b.name?.text() ?? null, b.named, b.simple]);`);
  assert.deepEqual(found, [
    ["import-default", "fetch", [], true],
    ["import-default", "f2", ["Headers"], false],
    ["import-namespace", "nf", [], false],
    ["import-named", null, ["Response"], false],
    ["import-side-effect", null, [], false],
    ["import-type", null, [], false],
    ["reexport", null, [], false],
    ["require", "r1", [], true],
    ["require-default", "r2", [], true],
    ["require-inline", null, [], false],
    ["dynamic-import", null, [], false],
  ]);
});

const calls = `const f = require("node-fetch");
async function a(url) { const res = await f(url, { method: "POST", agent, compress: false }); return res.json(); }
async function b(url) { return (await f(url)).headers.get("etag"); }
const c = (url) => f(url).then((r) => r.text());
const d = (url, o) => f(url, o).catch(fail);
function e(res) { return res.body; }
`;

test("findCalls reads each call's URL, init, node-fetch's own options and how the response is reached", async () => {
  const found = await query(calls, `return nf.findCalls(root).map((c) => ({
    url: c.url?.text(), init: c.init?.text() ?? null, options: c.options ? [...c.options.keys()] : null, extra: c.extraOptions,
    via: c.response.via, name: c.response.name?.text() ?? null,
    uses: nf.responseUses(c)?.map((u) => u.parent().text()) ?? null,
  }));`);
  assert.deepEqual(found, [
    { url: "url", init: '{ method: "POST", agent, compress: false }', options: null, extra: [], via: "await-const", name: "res", uses: ["res.json", "res", "res.body"] },
    { url: "url", init: null, options: [], extra: [], via: "await-expression", name: null, uses: ["(await f(url)).headers"] },
    { url: "url", init: null, options: [], extra: [], via: "then", name: "r", uses: ["r.text"] },
    { url: "url", init: "o", options: null, extra: [], via: "other", name: null, uses: null },
  ]);
});

test("extraOptions names node-fetch's own options in a plain init", async () => {
  const found = await query(`import f from "node-fetch";\nf(u, { method: "GET", compress: false, follow: 2, size: 10 });\n`, `return nf.findCalls(root).map((c) => c.extraOptions);`);
  assert.deepEqual(found, [["compress", "follow", "size"]]);
});

test("the API tables", async () => {
  const found = await query("x;\n", `return [nf.MODULE, nf.EXTRA_OPTIONS.includes("agent"), nf.RESPONSE_EXTRAS.includes("headers.raw")];`);
  assert.deepEqual(found, ["node-fetch", true, true]);
});

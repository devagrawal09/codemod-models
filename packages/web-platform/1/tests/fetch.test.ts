import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, query } from "./helpers.ts";

const source = `async function load(id, signal) {
  const res = await fetch("https://api.test/items", {
    method: "post",
    headers: { "X-Id": id, accept: "application/json" },
    body: JSON.stringify({ id }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(res.statusText);
  const data = await res.json();
  return [data, res.headers.get("etag"), res];
}
globalThis.fetch(url);
window.fetch(new Request(url), opts);
`;

test("findFetchCalls reads each call's parts", async () => {
  const calls = await query(source, `return wp.findFetchCalls(root).map((c) => ({
    callee: c.callee, url: c.url?.text() ?? null, method: c.method,
    headers: c.headers?.map(([k, v]) => [k, v.text()]) ?? null,
    json: c.json?.text() ?? null, timeout: c.timeout?.text() ?? null,
    awaited: !!c.awaited, response: c.response?.text() ?? null, options: c.options ? [...c.options.keys()] : null,
  }));`);
  assert.deepEqual(calls, [
    { callee: "fetch", url: '"https://api.test/items"', method: "POST", headers: [["X-Id", "id"], ["accept", '"application/json"']], json: "{ id }", timeout: "5000", awaited: true, response: "res", options: ["method", "headers", "body", "signal"] },
    { callee: "globalThis.fetch", url: "url", method: "GET", headers: [], json: null, timeout: null, awaited: false, response: null, options: [] },
    { callee: "window.fetch", url: "new Request(url)", method: null, headers: null, json: null, timeout: null, awaited: false, response: null, options: null },
  ]);
});

test("a file that declares its own fetch has no bare global calls", async () => {
  const calls = await query(`import fetch from "./my-fetch.js";\nfetch("/a");\nglobalThis.fetch("/b");\n`, `return wp.findFetchCalls(root).map((c) => c.callee);`);
  assert.deepEqual(calls, ["globalThis.fetch"]);
  assert.deepEqual(await query(`function f(fetch) { return fetch("/a"); }\n`, `return wp.findFetchCalls(root).length;`), 0);
});

test("responseReads lists what the code does with a response", async () => {
  const reads = await query(source, `const call = wp.findFetchCalls(root)[0];
    return wp.responseReads(call.response).map((r) => [r.member, r.awaited]);`);
  assert.deepEqual(reads, [["ok", false], ["statusText", false], ["json", true], ["headers.get", false], ["other", false]]);
});

test("fetchCallText builds a call from parts", async () => {
  const built = await query("x;\n", `return [
    wp.fetchCallText({ url: '"https://api.test/items"' }),
    wp.fetchCallText({ url: '"https://api.test/items"', method: "POST", headers: [["X-Id", "id"]], json: "{ id }", timeout: "5000" }),
    wp.fetchCallText({ url: '"https://api.test/items?a=1"', query: [["page", "n"]] }),
    wp.fetchCallText({ url: "base", query: "params", headers: "h", body: "form", redirect: "manual", global: true }),
    wp.fetchCallText({ url: "u", json: "v", headers: [["Content-Type", '"application/vnd.api+json"']], global: true }),
  ];`);
  assert.deepEqual(built, [
    'fetch("https://api.test/items")',
    'fetch("https://api.test/items", { method: "POST", headers: { "X-Id": id, "content-type": "application/json" }, body: JSON.stringify({ id }), signal: AbortSignal.timeout(5000) })',
    'fetch(`https://api.test/items?a=1&${new URLSearchParams({ "page": n })}`)',
    'globalThis.fetch(`${base}${String(base).includes("?") ? "&" : "?"}${new globalThis.URLSearchParams(params)}`, { headers: h, body: form, redirect: "manual" })',
    'globalThis.fetch(u, { headers: { "Content-Type": "application/vnd.api+json" }, body: globalThis.JSON.stringify(v) })',
  ]);
});

test("replaceWithFetch and the response helpers make edits and text", async () => {
  const out = await edit(`const res = await http("/a");\n`, `const call = root.find("http($$$)");
    return [wp.replaceWithFetch(call, { url: '"/a"', method: "DELETE" })];`);
  assert.equal(out, `const res = await fetch("/a", { method: "DELETE" });\n`);
  const text = await query("x;\n", `return [wp.responseBodyText("res"), wp.responseBodyText("res", "text", { await: false }), wp.responseOkText("res"), wp.throwUnlessOkText("res")];`);
  assert.deepEqual(text, ["await res.json()", "res.text()", "res.ok", "if (!res.ok) throw new Error(`HTTP ${res.status}`);"]);
});

test("the fetch helpers' edits parse", async () => {
  const out = await edit(`load();\n`, `return [root.find("load()").replace(wp.fetchCallText({ url: "u", query: [["q", "term"]], json: "{ a: 1 }", timeout: "100" }))];`);
  assert.equal(out, 'fetch(`${u}${String(u).includes("?") ? "&" : "?"}${new URLSearchParams({ "q": term })}`, { headers: { "content-type": "application/json" }, body: JSON.stringify({ a: 1 }), signal: AbortSignal.timeout(100) });\n');
});

test("replaceCalleeWithFetch swaps the callee and keeps the arguments", async () => {
  const out = await edit(`const r = await http(url, init);\n`, `return [wp.replaceCalleeWithFetch(root.find("http($$$)").field("function"), true)];`);
  assert.equal(out, `const r = await globalThis.fetch(url, init);\n`);
});

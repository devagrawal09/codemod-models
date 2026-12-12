import assert from "node:assert/strict";
import { test } from "node:test";
import { edit, query } from "./helpers.ts";

const bindings = `import rp from "request-promise";
import * as ns from "request-promise-native";
import { get } from "request";
import type { Options } from "request";
export { del } from "request";
const request = require("request");
const api = request.defaults({ baseUrl: "https://api.test", json: true });
const setup = require("request").defaults({ timeout: 100 });
async function lazy() { return await import("request-promise"); }
const other = require("got");
`;

test("findBindings lists every way the file reaches request, with defaults() bindings", async () => {
  const found = await query(bindings, `return rq.findBindings(root).map((b) => [b.module, b.form, b.name?.text() ?? null, b.promise, b.simple]);`);
  assert.deepEqual(found, [
    ["request-promise", "import-default", "rp", true, true],
    ["request-promise-native", "import-namespace", "ns", true, false],
    ["request", "import-named", null, false, false],
    ["request", "import-type", null, false, false],
    ["request", "reexport", null, false, false],
    ["request", "require", "request", false, true],
    ["request", "require-inline", null, false, false],
    ["request-promise", "dynamic-import", null, true, false],
    ["request", "defaults", "api", false, true],
  ]);
});

const calls = `const request = require("request");
const rp = require("request-promise");
request("https://a.test", { json: true }, (err, res, body) => console.log(body));
request.get("https://a.test/file").pipe(process.stdout);
const stream = request({ uri: "https://a.test", method: "PUT", body: data, auth: { user: "u" }, extra: 1 });
stream.on("error", fail);
async function f(id) {
  const a = await rp.post({ url: \`https://a.test/\${id}\`, json: true, body: { id } });
  rp.del("https://a.test/x").then(done);
  const opts = { uri: "https://a.test", qs: { q: 1 } };
  return rp(opts);
}
const jar = request.jar();
`;

test("findCalls reads each call: member, method, URL, options, callback and use", async () => {
  const found = await query(calls, `return rq.findCalls(root).map((c) => ({
    member: c.member, kind: c.kind, method: c.method, url: c.url?.text() ?? null,
    options: c.options ? (c.options.props ? [...c.options.props.keys()] : "opaque") : c.optionsArg?.text() ?? null,
    unknown: c.options?.unknown ?? [],
    callback: c.callbackParams ? [c.callbackParams.error?.text(), c.callbackParams.response?.text(), c.callbackParams.body?.text()] : null,
    use: c.use, stream: c.streamMembers,
  }));`);
  assert.deepEqual(found, [
    { member: null, kind: "request", method: "GET", url: '"https://a.test"', options: ["json"], unknown: [], callback: ["err", "res", "body"], use: "discarded", stream: [] },
    { member: "get", kind: "request", method: "GET", url: '"https://a.test/file"', options: null, unknown: [], callback: null, use: "stream", stream: ["pipe"] },
    { member: null, kind: "request", method: "PUT", url: '"https://a.test"', options: ["uri", "method", "body", "auth", "extra"], unknown: ["extra"], callback: null, use: "stream", stream: ["on"] },
    { member: "post", kind: "request", method: "POST", url: "`https://a.test/${id}`", options: ["url", "json", "body"], unknown: [], callback: null, use: "await", stream: [] },
    { member: "del", kind: "request", method: "DELETE", url: '"https://a.test/x"', options: null, unknown: [], callback: null, use: "then", stream: [] },
    { member: null, kind: "request", method: "GET", url: null, options: "opts", unknown: [], callback: null, use: "returned", stream: [] },
    { member: "jar", kind: "jar", method: null, url: null, options: null, unknown: [], callback: null, use: "value", stream: [] },
  ]);
});

test("usesOf matches by name, so a shadowing parameter is a use that isn't a call", async () => {
  const found = await query(`import rp from "request-promise";\nasync function load(rp) { return await rp({ uri: "https://a.test", json: true }); }\n`, `const [b] = rq.findBindings(root);
    return rq.usesOf(b).map((u) => [u.parent().kind(), rq.callAt(u, b) ? "call" : "other"]);`);
  assert.deepEqual(found, [["required_parameter", "other"], ["call_expression", "call"]]);
});

test("optionsOf reads a literal and names the options request doesn't document", async () => {
  const found = await query(`x({ uri: "u", "json": true, resolveWithFullResponse: true, foo: 1 });\ny({ ...base, uri: "u" });\n`, `const objs = root.findAll({ rule: { kind: "object" } });
    const a = rq.optionsOf(objs[0], false), b = rq.optionsOf(objs[0], true), c = rq.optionsOf(objs[1]);
    return [a.unknown, b.unknown, b.get("json").text(), c.props];`);
  assert.deepEqual(found, [["resolveWithFullResponse", "foo"], ["foo"], "true", null]);
});

test("removeBinding empties the binding's statement", async () => {
  const out = await edit(`const rp = require("request-promise");\nmodule.exports = rp;\n`, `return [rq.removeBinding(rq.findBindings(root)[0])];`);
  assert.equal(out, `\nmodule.exports = rp;\n`);
});

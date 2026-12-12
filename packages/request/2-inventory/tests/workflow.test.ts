import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

const api = `const request = require("request");
const rp = require("request-promise");
request("https://a.test/items", { json: true }, (err, res, body) => done(body));
request.get("https://a.test/file").pipe(process.stdout);
const client = request.defaults({ baseUrl: "https://a.test" });
export async function load(id, opts) {
  const item = await rp.get(\`https://a.test/items/\${id}\`, { json: true });
  await rp.post({ uri: "https://a.test/items", json: true, body: item, auth: { user: "u" }, retries: 2 });
  return rp(opts);
}
`;
const other = `import * as ns from "request-promise-native";
export { del } from "request";
const plain = require("got");
`;

test("lists every request call with what blocks it, and the bindings no call goes through", async () => {
  const run = await runWorkflow(workflow, { target: { "src/api.js": api, "src/other.ts": other, "src/none.js": "module.exports = 1;\n" }, host: "quickjs" });
  assert.ok(run.ok, run.steps.find((s) => s.error)?.error ?? run.error ?? undefined);
  assert.deepEqual(run.changes, {}, "edits nothing");
  const out = run.output as any;
  assert.deepEqual(
    out.calls.map((c: any) => [c.line, c.call, c.method, c.url, c.callback, c.use, c.blockers]),
    [
      [3, "request", "GET", '"https://a.test/items"', true, "discarded", ["callback"]],
      [4, "request.get", "GET", '"https://a.test/file"', false, "stream", ["stream"]],
      [5, "request.defaults", null, null, false, "value", ["defaults", "option:baseUrl"]],
      [7, "rp.get", "GET", "`https://a.test/items/${id}`", false, "await", []],
      [8, "rp.post", "POST", '"https://a.test/items"', false, "await", ["option:auth", "unknown-option:retries"]],
      [9, "rp", "GET", null, false, "returned", ["dynamic-url", "opaque-options"]],
    ],
  );
  assert.deepEqual(out.bindings, [
    { file: "src/other.ts", line: 1, module: "request-promise-native", form: "import-namespace" },
    { file: "src/other.ts", line: 2, module: "request", form: "reexport" },
  ]);
  assert.deepEqual(out.counts, { calls: 6, ready: 1, blocked: 5, blockers: { callback: 1, stream: 1, defaults: 1, "option:baseUrl": 1, "option:auth": 1, "unknown-option:retries": 1, "dynamic-url": 1, "opaque-options": 1 } });
});

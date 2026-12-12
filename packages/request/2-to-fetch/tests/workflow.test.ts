/**
 * workflow.ts, end to end, on Dot's target fixtures (tests/workflow-fixtures/<case>/{input,expected}): the Node
 * target guard reads package.json engines, .nvmrc, action runtimes and CI. Each runs twice.
 */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { readTree } from "./helpers.ts";

const root = fileURLToPath(new URL("./workflow-fixtures/", import.meta.url));
const workflow = new URL("../workflow.ts", import.meta.url);

async function run(tree: Record<string, string>): Promise<Record<string, string>> {
  const result = await runWorkflow(workflow, { target: tree, host: "quickjs" });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  const out = { ...tree };
  for (const [path, text] of Object.entries(result.changes)) {
    if (typeof text === "string") out[path] = text;
    else delete out[path];
  }
  return out;
}

for (const name of readdirSync(root).sort()) {
  test(name, async () => {
    const input = readTree(`${root}${name}/input`);
    const expected = readTree(`${root}${name}/expected`);
    const first = await run(input);
    assert.deepEqual(first, expected);
    assert.deepEqual(await run(first), expected, "a second run changes nothing");
  });
}

test("the workflow reports what it moved and what it left for you", async () => {
  const result = await runWorkflow(workflow, {
    target: {
      "package.json": JSON.stringify({ engines: { node: ">=20" } }),
      "src/a.js": `const rp = require("request-promise");\nmodule.exports = async () => await rp({ uri: "https://example.com/items", json: true });\n`,
      "src/b.js": `const request = require("request");\nrequest.get("https://example.com/items").pipe(process.stdout);\n`,
      "src/c.js": `module.exports = 1;\n`,
    },
    host: "quickjs",
  });
  assert.ok(result.ok, result.error ?? undefined);
  assert.deepEqual(result.output, {
    files: [
      { file: "src/a.js", migrated: 1, flagged: 0 },
      { file: "src/b.js", migrated: 0, flagged: 1 },
    ],
    leftForYou: ["src/b.js"],
  });
});

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { runWorkflow } from "codemod/testing";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
const fixtures = new URL("./fixtures/", import.meta.url);

async function run(path: string, text: string) {
  const result = await runWorkflow(workflow, { target: { [path]: text }, host: "quickjs" });
  assert.ok(result.ok, result.steps.find(s => s.error)?.error ?? result.error ?? undefined);
  return result;
}

test("preserves observable scalar values on Node, including null vs undefined", async () => {
  const source = `
const { parse } = require("node:url");
const root = parse("/items?a=one+two#", true);
module.exports = [
  root.query.a, root.query.missing, root.pathname, root.hash, root.search, root.path,
  parse("/items?").query, parse("/items?").path, parse("/items?").search,
  parse("/items").query, parse("/items").hash, parse("/items").path,
  parse("https://EXAMPLE.test").href, parse("https://example.test").port,
  parse("https://example.test:8443").port,
];`;
  const path = "src/values.cjs";
  const migrated = (await run(path, source)).changes[path];
  assert.equal(typeof migrated, "string");
  assert.doesNotMatch(migrated as string, /\bparse\b/);
  const values = (text: string) => {
    const module = { exports: [] as unknown[] };
    runInNewContext(text, { module, require: createRequire(import.meta.url) });
    return Array.from(module.exports);
  };
  assert.deepEqual(values(migrated as string), values(source));
});

test("keeps the legacy parse binding for rest destructuring and allocates fresh aliases", async () => {
  const source = `
const { parse, ...rest } = require("url");
const CodemodURL = 1;
console.log(parse("/items").pathname, rest.parse, CodemodURL);
`;
  const path = "src/rest.cjs";
  const edited = (await run(path, source)).changes[path];
  assert.equal(edited, source.replace('const { parse', 'const { URL: CodemodURL2 } = require("url");\nconst { parse')
    .replace('parse("/items")', 'new CodemodURL2("/items", "http://codemod.invalid")'));
  assert.deepEqual((await run(path, edited as string)).changes, {});
});

test("reports a guard when the URL module is mutated elsewhere in the file", async () => {
  const source = `
const url = require("url");
url.URL = fake;
console.log(require("url").parse("/items").pathname);
`;
  const edited = (await run("src/write.cjs", source)).changes["src/write.cjs"] as string;
  assert.match(edited, /TODO\(node-url-parse\): Review this dynamic or mutable legacy parser reference/);
  assert.doesNotMatch(edited, /new .*\.URL/);
});

test("avoids a TypeScript type-name collision when importing the URL constructor", async () => {
  const source = `
import { parse } from "node:url";
type CodemodURL = string;
const result: CodemodURL = parse("/items").pathname;
`;
  const result = await run("src/types.ts", source);
  assert.equal(result.changes["src/types.ts"], `
import { URL as CodemodURL2 } from "node:url";
type CodemodURL = string;
const result: CodemodURL = new CodemodURL2("/items", "http://codemod.invalid").pathname;
`);
});

for (const name of readdirSync(fixtures).sort()) {
  test(name, async () => {
    const source = readFileSync(new URL(`${name}/input.js`, fixtures), "utf8");
    const expected = readFileSync(new URL(`${name}/expected.js`, fixtures), "utf8");
    const path = "src/client.js";
    const first = await run(path, source);
    assert.equal(first.changes[path] ?? source, expected);
    const second = await run(path, expected);
    assert.deepEqual(second.changes, {}, "a second run changes nothing");
  });
}

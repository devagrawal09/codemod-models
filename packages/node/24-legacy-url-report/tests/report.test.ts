import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";

test("reports attribution, static inputs and consumer fields without edits", async () => {
  const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
  const result = await runWorkflow(workflow, { host: "quickjs", target: {
    "src/data.ts": [
      `import { parse as read } from "node:url";`,
      `const path = "/items?q=one";`,
      `const result = read(path, true);`,
      `console.log(result.query.q, result.pathname);`,
      `export const parseLater = read;`,
      `export const dynamic = (input: string) => read(input);`,
    ].join("\n"),
    "src/unrelated.cjs": `const url = require("url-parse"); url.parse("/");`,
  } });
  assert.ok(result.ok, result.steps.find(s => s.error)?.error ?? result.error ?? undefined);
  assert.deepEqual(result.changes, {});
  assert.deepEqual(result.output, { files: [{ file: "src/data.ts", uses: [
    { line: 3, form: "import", kind: "call", staticInput: true, consumer: "local", fields: ["query.q", "pathname"], parseQueryString: true, slashesDenoteHost: false },
    { line: 5, form: "import", kind: "escape" },
    { line: 6, form: "import", kind: "call", staticInput: false, consumer: "other", fields: [], parseQueryString: false, slashesDenoteHost: false },
  ] }] });
});

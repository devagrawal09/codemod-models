import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { LAYOUT, PAGE, manifest, MIGRATION_ONLY, runWorkflow } from "./harness.ts";
import { runtimeImports } from "./tools/compare-runtime-imports.mjs";

// Source fixtures, not recorded responses such as param-encoding/*.json.
const fixtures = [
  "default-slash-order", "intl-config-data", "intl-extension-boundary", "metadata-policy",
  "metadata-segments/app", "pages-api", "request-connection", "runtime-parity", "scoped-garden",
];
const root = fileURLToPath(new URL("./fixtures/", import.meta.url));
const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
const old = process.env.NEXT_START_RUNTIME_BASELINE_WORKFLOW;
const capture = process.env.NEXT_START_RUNTIME_BASELINE_CAPTURE;
// The baseline includes the native-safe connection import change.
const snapshot = new URL("./fixtures/runtime-import-sequences-baseline.json", import.meta.url);
const eslint = `export default [{files:["**/*.{js,jsx,ts,tsx}"],rules:{
  "import/order":["error",{
    groups:["builtin","external","internal",["parent","sibling"],"index","type"],
    alphabetize:{ order:"desc", caseInsensitive:true }, "newlines-between":"always"
  }]
}}];`;
const generated = /^(?:src\/(?:routes\/|start\/|(?:router|server)\.)|vite\.config\.)/;
const code = /\.[cm]?[jt]sx?$/;
const digest = (sequence: readonly unknown[]) => createHash("sha256").update(JSON.stringify(sequence)).digest("hex");

function sourceFixture(name: string) {
  const files: Record<string, string> = { "package.json": manifest(), "eslint.config.mjs": eslint };
  if (name === "pages-api") {
    files["app/layout.tsx"] = LAYOUT;
    files["app/page.tsx"] = PAGE;
  }
  function walk(directory: string, prefix = "") {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      // Side-by-side *.check.ts files are controls, not the deployed middleware.
      if (/frozen|sealed|held-out|unseen/i.test(entry.name) || entry.name === "node_modules" ||
          entry.name.endsWith(".check.ts")) continue;
      const path = join(directory, entry.name);
      const key = prefix + entry.name;
      if (entry.isDirectory()) walk(path, key + "/");
      else if (entry.isFile()) files[key] = readFileSync(path, "utf8");
    }
  }
  walk(join(root, name));
  return files;
}

test("all retained route fixtures keep the pre-spacing runtime import sequence", async () => {
  assert.equal(Boolean(old), Boolean(capture), "use a baseline workflow and a scratch capture path together");
  const baseline = old ? undefined : JSON.parse(readFileSync(snapshot, "utf8"));
  const actual: Record<string, { files: number; digest: string }> = {};
  let swapDetected = false;
  for (const name of fixtures) {
    const result = await runWorkflow(old ?? workflow, { host: "quickjs", target: sourceFixture(name), params: MIGRATION_ONLY });
    assert.equal(result.status, "succeeded", `${name}: ${result.steps.find(s => s.error)?.error ?? result.error}`);
    const files: Record<string, string> = {};
    for (const [file, text] of Object.entries(result.changes ?? {})) {
      if (typeof text !== "string" || !generated.test(file) || !code.test(file)) continue;
      const imports = runtimeImports(file, text);
      files[file] = digest(imports);
      if (swapDetected || !file.startsWith("src/routes/") || new Set(imports).size < 2) continue;
      const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
      const [a, b] = ast.statements.filter(node => ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly);
      if (!a || !b || a.getText(ast) === b.getText(ast)) continue;
      const swapped = text.slice(0, a.getStart(ast)) + b.getText(ast) + text.slice(a.end, b.getStart(ast))
        + a.getText(ast) + text.slice(b.end);
      assert.throws(() => assert.deepEqual(runtimeImports(file, swapped), imports), { code: "ERR_ASSERTION" });
      swapDetected = true;
    }
    assert.ok(Object.keys(files).some(file => file.startsWith("src/routes/")), name);
    const ordered = Object.entries(files).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    actual[name] = { files: ordered.length, digest: digest(ordered) };
    if (baseline) assert.deepEqual(actual[name], baseline[name], name);
  }
  assert.ok(swapDetected, "the runtime sequence checker must detect a swapped pair");
  if (capture) writeFileSync(capture, JSON.stringify(actual, null, 2) + "\n");
});

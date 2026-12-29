import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

test("global, scoped, shared and opaque ignore lists stay distinct", async () => {
  const dir = mkdtempSync(join(import.meta.dirname, ".flat-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(workflow, `import { step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { eslintLists } from "@codemod-models/eslint-9";
export default async function main() { return step("read", () => {
  const text = 'import other from "external"; const shared = ["private/"]; const cfg = [{ ignores: ["build/"] }, { files: shared, ignores: ["cache/"] }, { ignores: shared }, ...other]; export default cfg;';
  const { lists, opaque } = eslintLists(parse({ path: "eslint.config.mjs", text }).root());
  return { opaque: Boolean(opaque), lists: lists.map(list => [list.global, !!list.review, list.entries[0].text()]) };
}); }`);
    writeFileSync(join(dir, "codemod.yaml"), 'schema_version: "1.0"\nname: flat-reader\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n');
    const result = await runWorkflow(workflow, { target: { "index.js": "" }, host: "quickjs" });
    assert.equal(result.status, "succeeded", result.steps.at(-1)?.error ?? result.error);
    assert.deepEqual(result.steps.at(-1)!.result, { opaque: true, lists: [
      [true, false, '"build/"'], [false, true, '"cache/"'], [true, true, '"private/"'],
    ] });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

test("reports literal and dynamic date-fns format patterns without edits", async () => {
  const result = await runWorkflow(new URL("../workflow.ts", import.meta.url), { host: "quickjs", target: { "src/a.ts": `
import { format as f } from 'date-fns/format';
import * as df from 'date-fns';
f(date, 'YYYY');
df.format(date, pattern, options);
df.isValid(date);
other.format(date, pattern);` } });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  assert.deepEqual(result.changes, {});
  assert.deepEqual(result.output, { files: [{
    file: "src/a.ts",
    formats: [
      { line: 4, module: "date-fns/format", callee: "f", pattern: "YYYY", patternSource: "'YYYY'", options: null, optional: false },
      { line: 5, module: "date-fns", callee: "df.format", pattern: null, patternSource: "pattern", options: "options", optional: false },
    ],
  }] });
});

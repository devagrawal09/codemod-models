import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);

test("reports inventory without editing calls or requiring the native migration", async () => {
  const run = await runWorkflow(workflow, { host: "quickjs", target: {
    "a.js": `import vals from "lodash/values";\nconst v = vals({x: 1});\n`,
    "b.ts": `import _ from "lodash";\nimport has from "lodash.includes";\nconst checker = has.bind(null, [1]);\n`,
    "c.js": `console.log("no load");\n`,
  } });
  assert.ok(run.ok, run.steps.find((s) => s.error)?.error ?? run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  assert.deepEqual(run.output, {
    counts: { loads: 3, directCalls: 1 },
    loads: [
      { file: "a.js", line: 1, module: "lodash/values", member: "values", form: "default-import", local: "vals",
        blocker: null, otherUses: 0, calls: [{ line: 2, arguments: ["object"], optional: false, comments: false, typeArguments: false }] },
      { file: "b.ts", line: 1, module: "lodash", member: null, form: "default-import", local: "_",
        blocker: "method", otherUses: 0, calls: [] },
      { file: "b.ts", line: 2, module: "lodash.includes", member: "includes", form: "default-import", local: "has",
        blocker: "other-uses", otherUses: 1, calls: [] },
    ],
  });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("./facts.workflow.ts", import.meta.url);

test("module forms, alias calls and possible shadows", async () => {
  const fixture = `import each from "lodash-es/map.js";
import * as all from "lodash";
const findIt = require("lodash.find");
const vari = require("somewhere-else");
export { flatten } from "lodash-es";
const a = each<number>([1], /* round */ n => n);
const b = findIt?.([2], n => n);
function other(each: unknown) {}
`;
  const run = await runWorkflow(workflow, { target: { "fixture.ts": fixture }, host: "quickjs" });
  assert.ok(run.ok, run.steps.find((s) => s.error)?.error ?? run.error ?? undefined);
  assert.deepEqual(run.changes, {});
  assert.deepEqual(run.output, [
    { module: "lodash-es/map.js", member: "map", method: "map", local: "each", form: "default-import",
      blocker: "other-uses", otherUses: 1, calls: [[2, false, true, true]] },
    { module: "lodash", member: null, method: null, local: null, form: "other",
      blocker: "load-form", otherUses: 0, calls: [] },
    { module: "lodash.find", member: "find", method: "find", local: "findIt", form: "const-require",
      blocker: null, otherUses: 0, calls: [[2, true, false, false]] },
    { module: "lodash-es", member: null, method: null, local: null, form: "other",
      blocker: "load-form", otherUses: 0, calls: [] },
  ]);
});

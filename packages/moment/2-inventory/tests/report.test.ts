import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

test("reports Moment chains, opaque inputs and plugin/configuration sites without edits", async () => {
  const result = await runWorkflow(new URL("../workflow.ts", import.meta.url), { host: "quickjs", target: { "src/a.js": `
import m from 'moment';
import 'moment/locale/fr';
m.locale('fr');
m(new Date()).add(2, 'days').format('YYYY-MM-DD');
m(input).format(pattern);` } });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  assert.deepEqual(result.changes, {});
  assert.deepEqual(result.output, { files: [{
    file: "src/a.js",
    bindings: [
      { module: "moment", line: 2, form: "default", local: "m", otherUses: [4], factories: [
        { line: 5, input: "date-constructor", modified: false, methods: ["add", "format"], formats: ["YYYY-MM-DD"] },
        { line: 6, input: "opaque", modified: false, methods: ["format"], formats: [null] },
      ] },
      { module: "moment/locale/fr", line: 3, form: "other", local: null, otherUses: [], factories: [] },
    ],
    configuration: [3, 4],
  }] });
});

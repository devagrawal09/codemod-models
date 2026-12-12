import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const probe = new URL("./probe.ts", import.meta.url);

test("reads direct factories, fluent calls, opaque accesses and shared configuration", async () => {
  const result = await runWorkflow(probe, { host: "quickjs", target: { "source.ts": `
import m from "moment";
import type { Moment } from "moment";
const cjs = require("moment");
export * from "moment";
import "moment/locale/fr";
function late() { return import("moment-timezone"); }
m().clone().format("YYYY-MM-DD");
cjs(-1)?.format("HH:mm");
m("2020-01-01")["format"]("YYYY");
m(new Date()).valueOf;
m(locale);
m<unknown>().format("YYYY");
m.locale("fr");` } });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  assert.deepEqual(result.output, {
    bindings: [
      ["moment", "default", "m"], ["moment", "other", null], ["moment", "require", "cjs"],
      ["moment", "other", null], ["moment/locale/fr", "other", null], ["moment-timezone", "other", null],
    ],
    calls: [
      ["m", "now", false, [["clone", 0, false], ["format", 1, false]]],
      ["m", "iso-day", false, [[null, 1, false]]],
      ["m", "date-constructor", false, [["valueOf", null, false]]],
      ["m", "opaque", false, []],
      ["m", "now", true, [["format", 1, false]]],
      ["cjs", "timestamp", false, [["format", 1, true]]],
    ],
    configuration: ['import "moment/locale/fr";', 'import("moment-timezone")', "m.locale"],
  });
});

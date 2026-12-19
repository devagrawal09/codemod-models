import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildReport, renderReport, reportDestination, sampleRoute, type Issue } from "./report.ts";

const issue: Issue = {
  id: "runtime-protection", bucket: "app-specific", severity: "blocks-migration",
  locations: [{ file: "app/z.tsx", line: 101, route: "/x" }, { file: "app/z.tsx", line: 2 }],
  done: "No source files written.", next: "Provide an equivalent protected request boundary.",
  verify: "Compare signed-out request status and Location.", rerun: true,
};

test("duplicates group by stable ID, locations sort numerically, no machine paths", () => {
  const extra: Issue = { ...issue, locations: [...issue.locations, { file: "app/a.tsx", line: 4 }, { file: "/home/user/work/app.ts", line: 3 }] };
  const make = (issues: Issue[]) => buildReport({ workflow: "one-to-two", status: "refused", issues });
  const a = make([issue, extra]);
  assert.deepEqual(a, make([extra, issue]));
  assert.equal(a.issues.length, 1);
  assert.deepEqual(a.issues[0]!.locations.map(item => item.line), [4, 2, 101]);
  assert.doesNotMatch(JSON.stringify(a), /\/home\/user/);
  assert.match(renderReport(a), /3 locations/);
});

test("reports unavailable checks without implying a pass", () => {
  const report = buildReport({ workflow: "one-to-two", status: "planned", issues: [], checks: [
    { id: "route-parity", status: "unavailable", reason: "No proved mount." },
  ] });
  assert.match(renderReport(report), /Checks not run/);
  assert.match(renderReport(report), /No proved mount/);
});

test("synthetic route samples are safe, deterministic, and omit unsupported patterns", () => {
  assert.deepEqual(sampleRoute("/docs/[lang]/[[...rest]]"), ["/docs/codemod-sample"]);
  assert.deepEqual(sampleRoute("/"), ["/"]);
  assert.deepEqual(sampleRoute("/:id?"), ["/"]);
  assert.deepEqual(sampleRoute("/(.)intercepted"), ["/(.)intercepted"]);
  assert.deepEqual(sampleRoute("//example.com/"), []);
  assert.deepEqual(sampleRoute("/../unsafe"), []);
  assert.deepEqual(sampleRoute("/docs?key=value"), []);
  assert.deepEqual(sampleRoute("/unknown/{expression}"), []);
});

test("optional destination is only a relative JSON sidecar", () => {
  assert.equal(reportDestination("review/route-report.json"), "review/route-report.json");
  for (const path of ["../risk.json", ".git/file.json", "/tmp/bad.json", "app\\outside.json", "app/index.ts", "x/node_modules/report.json"]) {
    assert.equal(reportDestination(path), null);
  }
});

test("keeps app and workflow changes together and serializes rerun instructions last", () => {
  const report = buildReport({ workflow: "one-to-two", status: "refused", issues: [{
    ...issue, appChange: "Keep the request guard in a supported static matcher.",
    workflowChange: {
      step: "Plan request entry", file: "migration/config.ts", extensionPoint: "readGuard",
      model: "packages/example/1", fact: "Static matcher ownership",
      recognize: "Literal guard configuration", emit: "Equivalent target request guard",
      parity: "Equal protected responses or refuse", fixture: "Two auth states with no services",
      gates: ["node --test tests/guard.test.ts", "npm run typecheck"],
    },
    smallerChange: "app", rerunInstructions: "Fix the source case and rerun; no source edits were made.",
  }] });
  const row = report.issues[0]!;
  assert.equal(row.smallerChange, "app");
  assert.match(row.appChange ?? "", /static matcher/);
  assert.equal(row.workflowChange?.file, "migration/config.ts");
  assert.equal(Object.keys(row).at(-1), "rerun");
  assert.deepEqual(row.rerun, { supported: true, instructions: "Fix the source case and rerun; no source edits were made." });
});

import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildReport, renderReport, reportDestination, workflowOption, type Issue } from "./report.ts";

const example: Issue = {
  id: "custom-request-boundary", bucket: "not-yet-supported", severity: "blocks-migration",
  locations: [{ file: "app/z.tsx", line: 101, route: "/x" }, { file: "app/z.tsx", line: 2 }],
  done: "No app source files were written.",
  options: [
    { kind: "app", what: "Use an existing supported source adapter with the same guard.", where: "Source entry.", tradeoffs: ["Changes the source integration.", "Protection must remain identical."] },
    workflowOption({
      step: "Plan request entry", file: "migration/config.ts", extensionPoint: "readGuard",
      model: "packages/example/1", fact: "Static matcher ownership",
      recognize: "Literal guard configuration.", emit: "Equivalent target request guard.",
      parity: "Equal protected responses or refuse.", fixture: "Two auth states with no services.",
      gates: ["node --test tests/guard.test.ts"],
    }),
  ],
  verify: "Compare signed-out request status and Location.",
  rerun: { behavior: "A refused run has no migration edits to repeat." },
};

test("deduplicates kinds and options without losing paths or tradeoffs", () => {
  const extra: Issue = { ...example,
    locations: [...example.locations, { file: "app/a.tsx", line: 4 }, { file: "/example/project/app.ts", line: 3 }],
    options: [{ ...example.options[0]!, tradeoffs: ["Requires an app test."] }],
  };
  const make = (issues: Issue[]) => buildReport({ workflow: "one-to-two", status: "refused", issues });
  const a = make([example, extra]);
  assert.deepEqual(a, make([extra, example]));
  assert.equal(a.issues.length, 1);
  assert.deepEqual(a.issues[0]!.locations.map(item => item.line), [4, 2, 101]);
  assert.equal(a.issues[0]!.options.length, 2);
  assert.deepEqual(a.issues[0]!.options[0]!.tradeoffs, ["Changes the source integration.", "Protection must remain identical.", "Requires an app test."]);
  assert.doesNotMatch(JSON.stringify(a), /\/home\/user/);
  assert.match(renderReport(a), /3 locations/);
});

test("wire contract has options, no preference, no boot kit, and rerun facts last", () => {
  const report = buildReport({ workflow: "one-to-two", status: "refused", issues: [example] });
  assert.equal(report.schemaVersion, "2.0");
  assert.deepEqual(Object.keys(report), ["schemaVersion", "workflow", "status", "issues", "checks"]);
  const row = report.issues[0]!;
  assert.deepEqual(Object.keys(row), ["id", "bucket", "severity", "locations", "done", "options", "verify", "rerun"]);
  assert.match(row.options[1]!.where, /EXTENDING.md/);
  assert.match(row.rerun.behavior, /no migration edits/);
  assert.doesNotMatch(renderReport(report), /probe\.mjs|recommended|smaller change/i);
});

test("reports safe source marker/commit and unavailable checks without inventing a pass", () => {
  const report = buildReport({ workflow: "one-to-two", status: "planned", issues: [],
    source: { marker: "app/migration.json", commit: "1".repeat(40) },
    checks: [{ id: "plan", status: "unavailable", reason: "No proved mount." }],
  });
  assert.match(renderReport(report), /Checks not run/);
  assert.match(renderReport(report), /No proved mount/);
  assert.match(renderReport(report), /app\/migration.json/);
  assert.equal(buildReport({ workflow: "one-to-two", status: "planned", issues: [],
    source: { marker: "/tmp/bad", commit: "unknown" } }).source, undefined);
});

test("optional destination is only a relative JSON sidecar", () => {
  assert.equal(reportDestination("review/route-report.json"), "review/route-report.json");
  for (const path of ["../risk.json", ".git/file.json", "/tmp/bad.json", "app\\outside.json", "app/index.ts", "x/node_modules/report.json"]) {
    assert.equal(reportDestination(path), null);
  }
});

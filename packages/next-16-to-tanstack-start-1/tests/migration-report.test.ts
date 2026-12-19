import { test } from "node:test";
import assert from "node:assert/strict";
import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, runFixture } from "./harness.ts";

type Output = { report: MigrationReport };

test("one refusal reports independent output, request protection, static deployment and source observations without writes", async () => {
  const run = await runFixture(fixtureApp({
    "src/router.tsx": "export const existing = true;",
    "next.config.ts": `import { withBotId } from "botid/next/config";
      export default withBotId({ output: "export" });`,
    "app/team/[id]/page.tsx": 'export default function Team() { return null; }',
    "app/test-import.ts": 'import "next/dist/internal";',
  }));
  assert.equal(run.status, "failed", String(run.error));
  assert.deepEqual(run.changes, {});
  const report = (run.output as Output).report;
  assert.equal(report.status, "refused");
  assert.ok(report.issues.some(issue => issue.id === "output-conflict" && issue.options.some(o => o.kind === "app" && o.what.includes("source imports"))));
  assert.ok(report.issues.some(issue => issue.id === "botid" && issue.locations[0]?.file === "next.config.ts"));
  assert.ok(report.issues.some(issue => issue.id === "static-export" && issue.options.some(o => o.kind === "workflow" && o.where.includes("migrateNextConfig"))));
  assert.ok(report.issues.some(issue => issue.id === "private-next-import" && issue.locations[0]?.file === "app/test-import.ts"));
  assert.ok(report.checks.some(check => check.id === "route-inventory" && check.status === "passed"));
  assert.ok(!Object.hasOwn(report, "routes"));
});

test("report-only on a supported source writes only the explicit JSON sidecar", async () => {
  const run = await runFixture(fixtureApp(), { params: { reportOnly: true, report: "compatibility.json" } });
  assert.equal(run.status, "succeeded", String(run.error));
  assert.deepEqual(Object.keys(run.changes), ["compatibility.json"]);
  const report = (run.output as Output).report;
  assert.equal(report.status, "planned");
  assert.deepEqual(JSON.parse(run.changes["compatibility.json"]!), report);
});

test("migration writes neutral options and affected route locations beside the marker, with no probe", async () => {
  const run = await runFixture(fixtureApp({
    "app/readme.md/route.ts": 'export function GET() { return new Response("# Readme"); }',
  }));
  assert.equal(run.status, "succeeded", String(run.error));
  const report = (run.output as Output).report;
  assert.equal(report.status, "migrated");
  assert.equal(report.source?.marker, "src/start/migration.json");
  assert.ok(!Object.hasOwn(report, "routes"));
  const issue = report.issues.find(i => i.id === "markdown-response");
  assert.equal(issue?.locations[0]?.route, "/readme.md");
  assert.ok(issue?.options.some(o => o.kind === "app" && o.where.includes("src/start/migration.json")));
  assert.ok(issue?.options.some(o => o.kind === "workflow"));
  assert.match(issue?.rerun.behavior ?? "", /does not replan/);
  for (const entry of report.issues) for (const key of ["next", "appChange", "workflowChange", "smallerChange"]) assert.ok(!Object.hasOwn(entry, key));
  assert.deepEqual(JSON.parse(run.changes["src/start/report.json"]!), report);
  assert.match(run.changes["src/start/REPORT.md"]!, /Migration report/);
  assert.ok(!Object.hasOwn(run.changes, "src/start/probe.mjs"));
  const marker = JSON.parse(run.changes["src/start/migration.json"]!) as { created: string[] };
  assert.ok(marker.created.includes("src/start/report.json"));
});

test("an authored output conflict can be fixed entirely in the original source, then rerun", async () => {
  const content = "export const authored = true;";
  const blocked = await runFixture(fixtureApp({ "src/router.tsx": content }));
  assert.equal(blocked.status, "failed", String(blocked.error));
  assert.deepEqual(blocked.changes, {});
  const first = (blocked.output as Output).report.issues.find(issue => issue.id === "output-conflict");
  assert.ok(first?.options.some(o => o.kind === "app" && o.what.includes("nonreserved directory")));
  const reshaped = await runFixture(fixtureApp({ "src/source-router.tsx": content }));
  assert.equal(reshaped.status, "succeeded", String(reshaped.error));
  assert.equal((reshaped.output as Output).report.status, "migrated");
  assert.equal(reshaped.changes["src/source-router.tsx"], undefined);
  assert.ok(reshaped.changes["src/router.tsx"]);
});

test("an existing explicit report destination still returns diagnostics and never writes project files", async () => {
  const run = await runFixture(fixtureApp(), {
    params: { report: "package.json", install: false, finalize: false },
  });
  assert.equal(run.status, "failed", String(run.error));
  assert.deepEqual(run.changes, {});
  const report = (run.output as Output).report;
  assert.equal(report.status, "refused");
  assert.ok(report.issues.some(issue => issue.id === "report-path"));
  assert.ok(report.checks.some(check => check.id === "route-inventory" && check.status === "passed"));
});

test("a finalized repeat run returns the recorded report without revisiting direct output edits", async () => {
  const before = fixtureApp({
    "app/team/[id]/page.tsx": 'export default function Team() { return null; }',
  });
  const first = await runFixture(before);
  assert.equal(first.status, "succeeded", String(first.error));
  const after = Object.fromEntries(Object.entries({ ...before, ...first.changes }).filter(([, text]) => text !== null));
  const marker = JSON.parse(after["src/start/migration.json"]!);
  after["src/start/migration.json"] = JSON.stringify({ ...marker, finalized: true });
  after["src/router.tsx"] += "\n// A local edit after migration.\n";
  const second = await runFixture(after);
  assert.equal(second.status, "succeeded", String(second.error));
  assert.deepEqual(second.changes, {});
  assert.deepEqual((second.output as Output).report, (first.output as Output).report);
});

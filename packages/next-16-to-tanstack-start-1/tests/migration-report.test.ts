import { test } from "node:test";
import assert from "node:assert/strict";
import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, runFixture } from "./harness.ts";

type Output = { report: MigrationReport };

test("one refusal reports independent output, request protection, static deployment and route observations without writes", async () => {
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
  assert.ok(report.issues.some(issue => issue.id === "output-conflict" && issue.appChange?.includes("source imports")));
  assert.ok(report.issues.some(issue => issue.id === "botid" && issue.locations[0]?.file === "next.config.ts"));
  assert.ok(report.issues.some(issue => issue.id === "static-export" && issue.workflowChange?.extensionPoint.includes("migrateNextConfig")));
  assert.ok(report.issues.some(issue => issue.id === "private-next-import" && issue.locations[0]?.file === "app/test-import.ts"));
  assert.ok(report.routes.some(route => route.route === "/team/[id]" && route.samples.includes("/team/codemod-sample")));
});

test("report-only on a supported source writes only the explicit JSON sidecar", async () => {
  const run = await runFixture(fixtureApp(), { params: { reportOnly: true, report: "compatibility.json" } });
  assert.equal(run.status, "succeeded", String(run.error));
  assert.deepEqual(Object.keys(run.changes), ["compatibility.json"]);
  const report = (run.output as Output).report;
  assert.equal(report.status, "planned");
  assert.deepEqual(JSON.parse(run.changes["compatibility.json"]!), report);
});

test("migration writes a report and parity probe beside the marker with a route inventory", async () => {
  const run = await runFixture(fixtureApp());
  assert.equal(run.status, "succeeded", String(run.error));
  const report = (run.output as Output).report;
  assert.equal(report.status, "migrated");
  assert.deepEqual(report.routes[0]?.samples, ["/"]);
  assert.deepEqual(JSON.parse(run.changes["src/start/report.json"]!), report);
  assert.match(run.changes["src/start/REPORT.md"]!, /Migration report/);
  assert.match(run.changes["src/start/probe.mjs"]!, /loopback/);
  const marker = JSON.parse(run.changes["src/start/migration.json"]!) as { created: string[] };
  assert.ok(marker.created.includes("src/start/report.json"));
});

test("an authored output conflict can be fixed entirely in the original source, then rerun", async () => {
  const content = "export const authored = true;";
  const blocked = await runFixture(fixtureApp({ "src/router.tsx": content }));
  assert.equal(blocked.status, "failed", String(blocked.error));
  assert.deepEqual(blocked.changes, {});
  const first = (blocked.output as Output).report.issues.find(issue => issue.id === "output-conflict");
  assert.ok(first?.appChange?.includes("nonreserved directory"));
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
  assert.ok(report.routes.some(route => route.route === "/"));
});

test("a repeat run returns the recorded source report and does not replan the transformed app", async () => {
  const before = fixtureApp({
    "app/team/[id]/page.tsx": 'export default function Team() { return null; }',
  });
  const first = await runFixture(before);
  assert.equal(first.status, "succeeded", String(first.error));
  const after = Object.fromEntries(Object.entries({ ...before, ...first.changes }).filter(([, text]) => text !== null));
  const second = await runFixture(after);
  assert.equal(second.status, "succeeded", String(second.error));
  assert.deepEqual(second.changes, {});
  assert.deepEqual((second.output as Output).report, (first.output as Output).report);
});

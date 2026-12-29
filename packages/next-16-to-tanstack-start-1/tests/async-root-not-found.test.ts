import assert from "node:assert/strict";
import { test } from "node:test";
import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, runFixture, LAYOUT } from "./harness.ts";

test("flags the nested bound notFound status under an async root provider", async () => {
  const page = `import { notFound as missing } from "next/navigation";
export default async function Page() { await Promise.resolve(); return missing(); }`;
  const provider = `async function Provider({children}:{children:React.ReactNode}) { await Promise.resolve(); return <>{children}</>; }
` + LAYOUT.replace("{children}</body>", "<Provider>{children}</Provider></body>");
  const files = { "app/layout.tsx": provider, "app/nested/page.tsx": page };
  const run = await runFixture(fixtureApp(files));
  assert.equal(run.status, "succeeded", run.error);
  const output = run.output as { report: MigrationReport; flagged: { file: string; line: number; why: string }[] };
  assert.ok(output.flagged.some(f => f.file === "app/nested/page.tsx" && f.line === 2 &&
    /flush 200.*404/.test(f.why)), JSON.stringify(output.flagged));
  const finding = output.report.issues.find(issue => issue.id === "streaming-not-found");
  assert.ok(finding);
  assert.deepEqual(finding.locations, [{ file: "app/nested/page.tsx", line: 2, route: "/nested" }]);
  assert.match(finding.verify, /an early missing URL and the reported route/);
  assert.doesNotMatch(finding.verify, /tests\/tools/, "the registry package has no tests/");
  assert.ok(finding.options.some(option => option.kind === "workflow" && option.where.includes("emitServerPage")));
  assert.equal(output.report.checks.find(check => check.id === "build-and-http")?.status, "unavailable");

  const control = await runFixture(fixtureApp({ ...files, "app/layout.tsx": LAYOUT }));
  assert.equal(control.status, "succeeded", control.error);
  assert.ok(!(control.output as typeof output).report.issues.some(issue => issue.id === "streaming-not-found"));
});

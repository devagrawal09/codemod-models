import assert from "node:assert/strict";
import { test } from "node:test";
import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, MIGRATION_ONLY, runFixture } from "./harness.ts";

const config = 'import { createMDX as compiler } from "fumadocs-mdx/next";\nconst withMdx = compiler();\nexport default withMdx({});';
const assets = {
  "public/offline.html": "<p>Offline</p>",
  "public/sub/sw.js": "console.log('offline');",
  "public/_next/static/generated.js": "",
  "public/site.css": "html { color: black }",
  "app/example.js": "export const example = 1;",
};
const compilerIssue = "content-compiler-vite-proof";
const mimeIssue = "public-static-mime-proof";
const output = (result: { output?: unknown }) => (result.output as { report: MigrationReport }).report;

test("report-only identifies unrun installed proofs and names the source prerequisites without writing app code", async () => {
  const run = await runFixture(fixtureApp({
    ...assets,
    "next.config.ts": config,
    "tsconfig.json": '{"extends":"@example/absent-config/tsconfig.json"}',
  }), { params: { reportOnly: true, report: "compatibility.json" } });
  assert.equal(run.status, "succeeded", run.error);
  assert.deepEqual(Object.keys(run.changes), ["compatibility.json"]);
  const report = output(run);
  assert.deepEqual(JSON.parse(run.changes["compatibility.json"]!), report);
  assert.equal(report.status, "planned");
  assert.deepEqual(report.issues.find(i => i.id === mimeIssue)?.locations,
    [{ file: "public/offline.html" }, { file: "public/sub/sw.js" }]);
  assert.deepEqual(report.issues.find(i => i.id === compilerIssue)?.locations, [{ file: "next.config.ts", line: 2 }]);
  assert.ok(report.issues.find(i => i.id === compilerIssue)?.options.some(o => o.what.includes("pnpm --filter 'fumadocs-mdx...' run build")));
  assert.ok(report.issues.some(i => i.id === "typescript-paths-proof" && i.locations[0]?.file === "tsconfig.json"));
  for (const id of ["public-static-mime", "content-compiler-vite"]) {
    const check = report.checks.find(c => c.id === id);
    assert.equal(check?.status, "unavailable");
    assert.match(check.reason ?? "", /does not probe installed source packages/);
  }
  assert.ok(!run.steps.some(s => /Read the selected app.s installed|Inspect the installed|Install dependencies/.test(s.label)));
});

test("missing installed source proof is not silently discarded by an actual migration", async () => {
  const run = await runFixture(fixtureApp({ ...assets, "next.config.ts": config, "tsconfig.json": '{"extends":"@example/absent-config/tsconfig.json"}' }));
  assert.equal(run.status, "succeeded", run.error);
  const report = output(run);
  assert.equal(report.status, "migrated");
  assert.ok(report.issues.some(i => i.id === mimeIssue));
  assert.ok(report.issues.some(i => i.id === compilerIssue));
  assert.equal(report.checks.find(c => c.id === "public-static-mime")?.status, "unavailable");
  assert.equal(report.checks.find(c => c.id === "content-compiler-vite")?.status, "unavailable");
  assert.equal(report.checks.find(c => c.id === "typescript-paths")?.status, "unavailable");
  assert.ok(report.issues.some(i => i.id === "typescript-paths-proof"));
  assert.doesNotMatch(run.changes["src/start/static-headers-entry.ts"] ?? "", /next-send-html-js/);
  assert.doesNotMatch(run.changes["vite.config.ts"] ?? "", /from "fumadocs-mdx\/vite"/);
  assert.deepEqual(JSON.parse(run.changes["src/start/report.json"]!), report);
});

test("verified source facts omit the gaps and wire the static MIME and compiler plans", async () => {
  const given = {
    "Read the selected app's installed Next public-file MIME profile": { stdout: "next-send-html-js\n", stderr: "", exitCode: 0 },
    "Inspect the installed Fumadocs Vite entry without running it": { stdout: "named\n", stderr: "", exitCode: 0 },
  };
  const run = await runFixture(fixtureApp({ ...assets, "next.config.ts": config }), { params: MIGRATION_ONLY, given: given as never });
  assert.equal(run.status, "succeeded", run.error);
  const report = output(run);
  assert.ok(report.issues.every(i => i.id !== mimeIssue && i.id !== compilerIssue));
  assert.equal(report.checks.find(c => c.id === "public-static-mime")?.status, "passed");
  assert.equal(report.checks.find(c => c.id === "content-compiler-vite")?.status, "passed");
  assert.match(run.changes["src/start/static-headers-entry.ts"] ?? "", /next-send-html-js/);
  assert.match(run.changes["vite.config.ts"] ?? "", /from "fumadocs-mdx\/vite"/);
});

test("an independent proof gap remains visible when an ownership blocker stops migration before writing", async () => {
  const run = await runFixture(fixtureApp({
    ...assets,
    "next.config.ts": config,
    "src/router.tsx": "export const authored = true;",
    "tsconfig.json": '{"extends":"@example/absent-config/tsconfig.json"}',
  }));
  assert.equal(run.status, "failed", run.error);
  assert.deepEqual(run.changes, {});
  const report = output(run);
  assert.equal(report.status, "refused");
  assert.ok(report.issues.some(i => i.id === "output-conflict"));
  assert.ok(report.issues.some(i => i.id === compilerIssue));
  assert.ok(report.issues.some(i => i.id === mimeIssue));
  assert.ok(report.issues.some(i => i.id === "typescript-paths-proof"));
  assert.equal(report.checks.find(c => c.id === "typescript-paths")?.status, "unavailable");
});

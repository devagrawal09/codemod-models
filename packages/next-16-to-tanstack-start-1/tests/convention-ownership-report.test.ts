import { test } from "node:test";
import assert from "node:assert/strict";
import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, runFixture } from "./harness.ts";
type Output = { report: MigrationReport };
const opaque = {
  "next.config.ts": 'import wrap from "./adapter"; export default wrap({});',
  "adapter.ts": 'export default function wrap(config) { return { ...config, pageExtensions: ["check.ts", "tsx"] }; }',
};
const hook = 'export function register() {}';
const boundary = 'export function middleware() { return new Response("test"); }';
const params: Record<string, boolean>[] = [{ reportOnly: true }, { install: false, finalize: false }];
for (const mode of params) {
  for (const [name, input, candidates] of [
    ["instrumentation pair", { "instrumentation.ts": hook, "instrumentation.check.ts": hook }, ["instrumentation.ts", "instrumentation.check.ts"]],
    ["sole nondefault", { "middleware.check.ts": boundary }, ["middleware.check.ts"]],
    ["both convention categories", { "middleware.ts": boundary, "middleware.check.ts": boundary, "instrumentation.ts": hook, "instrumentation.check.ts": hook }, ["middleware.ts", "middleware.check.ts", "instrumentation.ts", "instrumentation.check.ts"]],
    ["ignored candidate", { ".gitignore": "middleware.check.ts\n", "middleware.ts": boundary, "middleware.check.ts": boundary }, ["middleware.ts", "middleware.check.ts"]],
    ["other directory candidate", { "middleware.ts": boundary, "src/middleware.check.ts": boundary }, ["middleware.ts", "src/middleware.check.ts"]],
  ] as const) test(`${name}: ${JSON.stringify(mode)}`, async () => {
    const run = await runFixture(fixtureApp({ ...opaque, ...input }), { params: mode });
    assert.equal(run.status, "failed", String(run.error));
    assert.deepEqual(run.changes, {});
    const report = (run.output as Output).report;
    assert.equal(report.status, "refused");
    const issue = report.issues.find(i => i.id === "convention-extension-ownership");
    assert.equal(issue?.severity, "blocks-migration");
    assert.deepEqual(issue.locations.map(l => l.file).sort(), ["next.config.ts", ...candidates].sort());
  });
}
test("known default and sole middleware is not an ownership blocker", async () => {
  const run = await runFixture(fixtureApp({ "next.config.ts": 'export default {};', "middleware.ts": boundary }), { params: { reportOnly: true } });
  assert.equal(run.status, "succeeded", String(run.error));
  assert.equal((run.output as Output).report.status, "planned");
  assert.ok(!(run.output as Output).report.issues.some(i => i.id === "convention-extension-ownership"));
  assert.deepEqual(run.changes, {});
});
test("known default duplicate boundaries remain refused", async () => {
  const run = await runFixture(fixtureApp({ "next.config.ts": 'export default {};', "middleware.ts": boundary, "proxy.ts": 'export function proxy() { return new Response("proxy"); }' }), { params: { reportOnly: true } });
  assert.equal(run.status, "failed", String(run.error));
  assert.equal((run.output as Output).report.status, "refused");
  assert.ok((run.output as Output).report.issues.some(i => i.id === "request-conventions"));
  assert.deepEqual(run.changes, {});
});

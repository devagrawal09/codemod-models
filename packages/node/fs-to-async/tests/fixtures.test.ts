import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertTree, fixtures, runWorkflow } from "codemod/testing";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
const UPDATE = Boolean(process.env.CODEMOD_UPDATE_FIXTURES);

/** What a fixture's report.json pins: the counts, and each line without its free-text detail. */
function pinned(output: unknown) {
  const report = output as {
    found: number;
    converted: number;
    functionsMadeAsync: number;
    sitesAwaited: number;
    byReason: Record<string, number>;
    reported: { file: string; line: number; call: string; reason: string; action: string }[];
  };
  return {
    found: report.found,
    converted: report.converted,
    functionsMadeAsync: report.functionsMadeAsync,
    sitesAwaited: report.sitesAwaited,
    byReason: report.byReason,
    reported: report.reported.map(({ file, line, call, reason, action }) => ({ file, line, call, reason, action })),
  };
}

// Each fixture: input/ is the target, expected/ the tree after the run, report.json the step report.
for (const fixture of fixtures(new URL("./fixtures/", import.meta.url))) {
  test(fixture.name, async () => {
    const run = await runWorkflow(WORKFLOW, { host: "quickjs", target: fixture.input });
    if (!run.ok) throw new Error(`workflow failed: ${run.error}\n${run.logs.map((l) => l.line).join("\n")}`);
    assertTree(run, fixture.expected);
    const path = join(fixture.dir, "report.json");
    const actual = pinned(run.output);
    if (UPDATE || !existsSync(path)) writeFileSync(path, `${JSON.stringify(actual, null, 2)}\n`);
    assert.deepEqual(actual, JSON.parse(readFileSync(path, "utf8")));
  });
}

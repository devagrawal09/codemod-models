/**
 * Prints a checker run: `node report.mjs <run.jsonl> [--json]`. Exits 1 when
 * the run left violations, 2 when it did not get to its Report step.
 */
import { readFileSync } from "node:fs";

/** The Report step's result of a run, or the run's error when it has none. */
export function readRun(path) {
  const events = readFileSync(path, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const finished = events.find((e) => e.event === "run_finished");
  const report = finished?.steps?.find((s) => s.label === "Report")?.result ?? null;
  const failedSteps = events.filter((e) => e.event === "step_finished" && e.status !== "succeeded").map((e) => `${e.label}: ${e.error}`);
  return { status: finished?.status ?? "missing", error: finished?.error ?? null, report, failedSteps };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const run = readRun(process.argv[2]);
  if (!run.report) {
    console.log(`no report (run ${run.status}): ${run.error}\n${run.failedSteps.join("\n")}`);
    process.exitCode = 2;
  } else if (process.argv.includes("--json")) {
    console.log(JSON.stringify(run.report, null, 2));
  } else {
    for (const f of run.report.violations) console.log(`${f.file}:${f.line}  ${f.rule}  ${f.message}`);
    console.log(`\n${run.report.violations.length} violation(s), ${run.report.fixed} fixed`);
    console.log(JSON.stringify(run.report.byRule, null, 1));
    for (const n of run.report.notes) console.log(`note: ${n}`);
  }
  if (run.report) process.exitCode = run.report.violations.length ? 1 : 0;
}

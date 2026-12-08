/**
 * Runs the checker on each fixture repo and compares its findings with
 * `expected.json`: `node tests/run.mjs [fixture…] [--print]`.
 *
 * Each fixture is copied to `.iso/fixtures/<name>` first (fixes write), then
 * checked with the CLI in `$CODEMOD_BIN` (default `.iso/codemod`) under an
 * isolated HOME (`env.sh`). A case lists every finding as
 * `file:line rule`, exactly; notes it must have, by substring; and, for
 * fixes, files that must match a `.expected` file next to the fixture.
 * `--print` shows what each fixture found instead of comparing.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readRun } from "./report.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const checkDir = dirname(here);
const iso = join(checkDir, ".iso");
const expected = JSON.parse(readFileSync(join(here, "expected.json"), "utf8"));
const args = process.argv.slice(2);
const print = args.includes("--print");
const only = args.filter((a) => !a.startsWith("--"));
const names = only.length ? only : Object.keys(expected);

let failed = 0;
for (const name of names) {
  const spec = expected[name] ?? { findings: [] };
  const target = join(iso, "fixtures", name);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(here, "fixtures", spec.fixture ?? name), target, { recursive: true });
  const git = (...a) => execFileSync("git", ["-C", target, "-c", "core.hooksPath=/dev/null", "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...a], { stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "fixture");
  const out = join(iso, "fixtures", `${name}.jsonl`);
  const params = (spec.params ?? []).flatMap((p) => ["--param", p]);
  try {
    execFileSync("bash", ["-c", `source "${join(checkDir, "env.sh")}" && check "$@"`, "check", target, out, ...params], { stdio: "ignore" });
  } catch {
    /** A run with violations exits non-zero; the report says what happened. */
  }
  const run = readRun(out);
  const problems = [];
  if (!run.report) problems.push(`no report (run ${run.status}): ${run.error} ${run.failedSteps.join("; ")}`);
  const got = (run.report?.violations ?? []).map((f) => `${f.file}:${f.line} ${f.rule}`).sort();
  if (print) {
    console.log(`== ${name}`);
    for (const f of run.report?.violations ?? []) console.log(`  ${f.file}:${f.line} ${f.rule}  ${f.message}`);
    for (const n of run.report?.notes ?? []) console.log(`  note: ${n}`);
    if (problems.length) console.log(`  ${problems.join("\n  ")}`);
    continue;
  }
  const want = [...spec.findings].sort();
  for (const f of want) if (!got.includes(f)) problems.push(`missing ${f}`);
  for (const f of got) if (!want.includes(f)) problems.push(`unexpected ${f}`);
  for (const note of spec.notes ?? []) if (!(run.report?.notes ?? []).some((n) => n.includes(note))) problems.push(`missing note "${note}"`);
  if (spec.fixed !== undefined && run.report?.fixed !== spec.fixed) problems.push(`fixed ${run.report?.fixed}, want ${spec.fixed}`);
  for (const file of spec.files ?? []) {
    const want = join(here, "fixtures", `${name}.expected`, file);
    const have = join(target, file);
    if (!existsSync(have) || readFileSync(have, "utf8") !== readFileSync(want, "utf8")) problems.push(`${file} differs from ${name}.expected/${file}:\n${existsSync(have) ? readFileSync(have, "utf8") : "(missing)"}`);
  }
  if (problems.length) {
    failed++;
    console.log(`FAIL ${name}\n  ${problems.join("\n  ")}`);
  } else console.log(`ok   ${name} (${got.length} finding(s))`);
}
if (!print) console.log(failed ? `\n${failed} fixture(s) failed` : `\nall ${names.length} fixtures pass`);
process.exitCode = failed ? 1 : 0;

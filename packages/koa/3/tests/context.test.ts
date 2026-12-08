import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deepStrictEqual, match, ok } from "node:assert/strict";
import { test } from "node:test";

const cli = process.env.CODEMOD_BIN;
test("ordered context reads use genuine constructors, handler bindings and exact continuations", { skip: !cli }, () => {
  const home = mkdtempSync(join(tmpdir(), "codemod-koa-"));
  const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  try {
    const result = spawnSync(cli!, [
      "--disable-analytics", "workflow", "run", "-w", fromHere("./probe.ts"), "--target", fromHere("./fixtures/"),
      "--dry-run", "--no-interactive", "--format", "jsonl",
    ], { encoding: "utf8", env: { ...process.env, RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"), CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"), HOME: home, CODEMOD_RUN_STORE_DIR: join(home, "runs"), CODEMOD_LAUNCHER: "0", CI: "1" } });
    const events = result.stdout.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
    const finished = events.find((event) => event.event === "run_finished");
    ok(result.status === 0 && finished, result.stderr + result.stdout.slice(-4000));
    const output = finished.output as { site: string; reads: [string, string | null][] }[];
    const at = (id: string) => output.find(({ site }) => site.includes(`"/${id}"`))?.reads;
    deepStrictEqual(at("legacy"), [["incoming.crossFile", '"legacy"']]);
    deepStrictEqual(at("separate"), [["incoming.crossFile", null]]);
    deepStrictEqual(at("modern"), [["c.routeKey", '"modern"']]);
    deepStrictEqual(at("after-next"), [["c.late", null]]);
    deepStrictEqual(at("reverse"), [["a.future", null]]);
    deepStrictEqual(at("overwrite"), [["a.key", '"second"']]);
    deepStrictEqual(at("opaque"), [["a.hidden", null]]);
    deepStrictEqual(at("no-next"), [["a.noNext", null]]);
    deepStrictEqual(at("detached-next"), [["a.race", null]]);
    deepStrictEqual(at("typed"), [["second.proof", '"typescript"']]);
    const app = output.find(({ site }) => site.startsWith("app.use"));
    match(app?.site ?? "", /continueRequest/);
    deepStrictEqual(app?.reads, [["context.appKey", '"application"'], ["context.appLate", null]]);
    deepStrictEqual(output.length, 11);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

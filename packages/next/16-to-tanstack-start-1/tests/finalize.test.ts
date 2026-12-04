// --param finalize=true. The commands' results are given (`given`), so these check what the
// workflow decides from them; scripts outside the tests run the real commands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";
import type { ShellTask } from "codemod/workflow";

import { findBinTask, routeCliCandidates } from "../src/finalize-commands.ts";

import { LAYOUT, PAGE, manifest } from "./harness.ts";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
const ok = (stdout = "") => ({ stdout, stderr: "", exitCode: 0 });

/** A pnpm monorepo with the app at apps/web and oxfmt set up at the root. The bins are plain files here: given results say they're installed. */
const monorepo = (extra: FileTree = {}): FileTree => ({
  "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0", devDependencies: { oxfmt: "^0.45.0" } }),
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  ".oxfmtrc.json": "{}\n",
  "README.md": "# demo\n",
  "node_modules/.bin/tsr": "",
  "node_modules/.bin/oxfmt": "",
  "apps/web/package.json": manifest({ name: "web" }),
  "apps/web/app/layout.tsx": LAYOUT,
  "apps/web/app/page.tsx": PAGE,
  ...extra,
});

const z = (...entries: string[]) => entries.map((e) => `${e}\0`).join("");

/** git status before the migration (README.md already changed) and after it. */
const gitGiven = {
  "Finalize: note changed files": ok(z(" M README.md")),
  "Finalize: note files the migration wrote": ok(
    z(" M README.md", " M apps/web/package.json", "?? apps/web/vite.config.ts", "?? apps/web/src/router.tsx", "?? apps/web/public/logo.png", " D apps/web/next.config.ts", " M pnpm-lock.yaml"),
  ),
};

const commandsGiven = {
  ...gitGiven,
  "Finalize: pnpm version": ok("9.15.0\n"),
  "Finalize: refresh pnpm-lock.yaml": ok("Done"),
  "Finalize: find tsr": ok("node_modules/.bin/tsr\n"),
  "Finalize: generate the route tree": ok("Generated route tree"),
  "Finalize: find the formatter": ok("node_modules/.bin/oxfmt\n"),
  "Finalize: format with oxfmt": ok(),
  "Finalize: frozen install": ok("Lockfile is up to date"),
};

/** `given` names only steps that run. */
const without = (given: Record<string, unknown>, ...labels: string[]) => Object.fromEntries(Object.entries(given).filter(([label]) => !labels.includes(label)));

const run = (target: FileTree, params: Record<string, string | boolean>, given: Record<string, unknown>) =>
  runWorkflow(WORKFLOW, { host: "quickjs", target, params: { app: "apps/web", ...params }, given: given as never });

const finalizeSteps = (r: Awaited<ReturnType<typeof run>>) => r.steps.filter((s) => s.label.startsWith("Finalize")).map((s) => s.label);

test("without finalize, the migration runs no command and reports no finalize result", async () => {
  const r = await run(monorepo(), {}, {});
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.deepEqual(finalizeSteps(r), []);
  assert.equal((r.output as Record<string, unknown>).finalize, undefined);
});

test("finalize refreshes the lockfile, generates the route tree with the app's tsr, formats only what the migration wrote, then checks a frozen install", async () => {
  const r = await run(monorepo(), { finalize: true }, commandsGiven);
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.deepEqual(finalizeSteps(r), [
    "Finalize: note changed files",
    "Finalize: note files the migration wrote",
    "Finalize: plan",
    "Finalize: pnpm version",
    "Finalize: refresh pnpm-lock.yaml",
    "Finalize: check package manager config",
    "Finalize: find tsr",
    "Finalize: generate the route tree",
    "Finalize: find the formatter",
    "Finalize: list the files to format",
    "Finalize: format with oxfmt",
    "Finalize: frozen install",
  ]);
  assert.deepEqual((r.output as Record<string, unknown>).finalize, {
    lockfile: { status: "refreshed", manager: "pnpm@9.15.0", lockfile: "pnpm-lock.yaml", configChanges: [] },
    routeTree: { status: "generated", command: "../../node_modules/.bin/tsr generate", output: "Generated route tree" },
    // The lockfile, an image and a removed file aren't given to oxfmt, nor README.md, which was changed before the run.
    format: { status: "formatted", formatter: "oxfmt", files: 3, skippedAlreadyChanged: ["README.md"] },
    frozenInstall: { status: "passed" },
  });
  assert.deepEqual(r.step("Finalize: list the files to format").result, ["apps/web/package.json", "apps/web/src/router.tsx", "apps/web/vite.config.ts"]);
});

test("finalize doesn't install with a package manager other than the one package.json declares", async () => {
  const r = await run(monorepo(), { finalize: true }, { ...without(commandsGiven, "Finalize: refresh pnpm-lock.yaml", "Finalize: find tsr", "Finalize: generate the route tree", "Finalize: frozen install"), "Finalize: pnpm version": ok("10.4.1\n") });
  assert.equal(r.status, "failed");
  assert.ok(!finalizeSteps(r).includes("Finalize: refresh pnpm-lock.yaml"));
  const report = (r.output as { finalize: Record<string, { status: string; why?: string }> }).finalize;
  assert.equal(report.lockfile!.status, "not run");
  assert.match(report.lockfile!.why!, /declares pnpm@9\.15\.0 but `pnpm --version` is 10\.4\.1/);
  assert.equal(report.routeTree!.status, "not run");
  assert.match(r.error ?? "", /finalize: lockfile: package\.json declares pnpm@9\.15\.0/);
});

test("finalize on a target without a lockfile at its root installs nothing and says where to run", async () => {
  const target = monorepo();
  delete target["pnpm-lock.yaml"];
  const r = await run(target, { finalize: true }, without(commandsGiven, "Finalize: pnpm version", "Finalize: refresh pnpm-lock.yaml", "Finalize: find tsr", "Finalize: generate the route tree", "Finalize: frozen install"));
  assert.equal(r.status, "failed");
  assert.ok(!finalizeSteps(r).some((s) => /version|refresh|frozen|route tree/.test(s)));
  const report = (r.output as { finalize: Record<string, { status: string; why?: string }> }).finalize;
  assert.match(report.lockfile!.why!, /no lockfile at the target's root for pnpm: run the workflow at the workspace root/);
});

test("a failing frozen install fails the run with its output", async () => {
  const r = await run(monorepo(), { finalize: true }, { ...commandsGiven, "Finalize: frozen install": { stdout: "", stderr: "ERR_PNPM_OUTDATED_LOCKFILE", exitCode: 1 } });
  assert.equal(r.status, "failed");
  assert.deepEqual((r.output as { finalize: Record<string, unknown> }).finalize.frozenInstall, { status: "failed", output: "ERR_PNPM_OUTDATED_LOCKFILE" });
});

test("formatScript runs that root script in place of a detected formatter; a script the repo doesn't have is reported", async () => {
  const target = monorepo({
    "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0", scripts: { "format:fix": "oxfmt" }, devDependencies: { oxfmt: "^0.45.0" } }),
  });
  const ran = await run(target, { finalize: true, formatScript: "format:fix" }, { ...without(commandsGiven, "Finalize: find the formatter", "Finalize: format with oxfmt"), "Finalize: format (format:fix)": ok("Formatted") });
  assert.equal(ran.status, "succeeded", ran.error ?? "");
  assert.deepEqual((ran.output as { finalize: Record<string, unknown> }).finalize.format, { status: "formatted", script: "format:fix", output: "Formatted" });

  const missing = await run(target, { finalize: true, formatScript: "fmt" }, without(commandsGiven, "Finalize: find the formatter", "Finalize: format with oxfmt"));
  assert.equal(missing.status, "failed");
  assert.deepEqual((missing.output as { finalize: Record<string, unknown> }).finalize.format, { status: "not run", why: 'the root package.json has no "fmt" script' });
});

test("with two formatters set up, finalize formats nothing and asks which", async () => {
  const target = monorepo({
    "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0", devDependencies: { oxfmt: "^0.45.0", prettier: "^3.0.0" } }),
    ".prettierrc": "{}\n",
  });
  const r = await run(target, { finalize: true }, without(commandsGiven, "Finalize: find the formatter", "Finalize: format with oxfmt"));
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.ok(!finalizeSteps(r).some((s) => s.startsWith("Finalize: format")));
  assert.match(String(((r.output as { finalize: Record<string, { why: string }> }).finalize.format!).why), /more than one formatter is set up \(oxfmt, prettier\): pass --param formatScript/);
});

/** Writes `tree` to a new directory and links the bins the way pnpm 12 does: .bin entries and packages are symlinks into node_modules/.pnpm. */
function pnpmLayout(tree: FileTree): string {
  const dir = mkdtempSync(join(tmpdir(), "next-start-finalize-"));
  for (const [path, text] of Object.entries(tree)) {
    if (path.startsWith("node_modules/")) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const link = (pkg: string, bin: string, name: string) => {
    const stored = `${pkg.replace("/", "+")}@1.0.0/node_modules/${pkg}`;
    mkdirSync(join(dir, "node_modules/.pnpm", stored, dirname(bin)), { recursive: true });
    writeFileSync(join(dir, "node_modules/.pnpm", stored, bin), "#!/usr/bin/env node\n");
    chmodSync(join(dir, "node_modules/.pnpm", stored, bin), 0o755);
    mkdirSync(dirname(join(dir, "node_modules", pkg)), { recursive: true });
    symlinkSync(join(pkg.includes("/") ? "../.pnpm" : ".pnpm", stored), join(dir, "node_modules", pkg));
    mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
    symlinkSync(join("..", pkg, bin), join(dir, "node_modules/.bin", name));
  };
  link("@tanstack/router-cli", "bin/tsr.cjs", "tsr");
  link("oxfmt", "bin/oxfmt", "oxfmt");
  return dir;
}

// The test harness copies a target without its directory symlinks, so this runs the steps' own
// commands with sh in a pnpm 12 layout and gives the workflow what they printed.
test("finalize finds tsr and the formatter through the symlinks pnpm 12 writes in node_modules/.bin", async () => {
  const dir = pnpmLayout(monorepo());
  const sh = (task: ShellTask) => {
    const { command } = (task as unknown as { content: { command: string } }).content;
    const done = spawnSync("sh", ["-c", command], { cwd: dir, encoding: "utf8" });
    return { stdout: done.stdout, stderr: done.stderr, exitCode: done.status ?? -1 };
  };
  try {
    const tsr = sh(findBinTask(routeCliCandidates("apps/web")));
    const oxfmt = sh(findBinTask(["node_modules/.bin/oxfmt"]));
    assert.deepEqual([tsr.stdout, tsr.exitCode, oxfmt.stdout, oxfmt.exitCode], ["node_modules/.bin/tsr\n", 0, "node_modules/.bin/oxfmt\n", 0]);
    assert.equal(sh(findBinTask(["node_modules/.bin/missing"])).exitCode, 1);

    const r = await run(monorepo(), { finalize: true }, { ...commandsGiven, "Finalize: find tsr": tsr, "Finalize: find the formatter": oxfmt });
    assert.equal(r.status, "succeeded", r.error ?? "");
    const report = (r.output as { finalize: Record<string, Record<string, unknown>> }).finalize;
    assert.equal(report.routeTree!.command, "../../node_modules/.bin/tsr generate");
    assert.deepEqual(report.format, { status: "formatted", formatter: "oxfmt", files: 3, skippedAlreadyChanged: ["README.md"] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a bin that isn't an executable file isn't run: finalize reports the route tree and format as not run", async () => {
  // monorepo() leaves node_modules/.bin/tsr and oxfmt as plain, non-executable files.
  const r = await run(monorepo(), { finalize: true }, without(commandsGiven, "Finalize: find tsr", "Finalize: generate the route tree", "Finalize: find the formatter", "Finalize: format with oxfmt"));
  assert.equal(r.status, "failed");
  assert.ok(!finalizeSteps(r).includes("Finalize: generate the route tree"));
  const report = (r.output as { finalize: Record<string, { status: string; why?: string }> }).finalize;
  assert.deepEqual(report.routeTree, { status: "not run", why: "the install left no node_modules/.bin/tsr: run `tsr generate` in apps/web" });
  assert.deepEqual(report.format, { status: "not run", why: "node_modules/.bin/oxfmt isn't installed" });
  assert.deepEqual(report.frozenInstall, { status: "passed" });
});

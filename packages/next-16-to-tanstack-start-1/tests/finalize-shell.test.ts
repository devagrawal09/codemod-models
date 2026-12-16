// Installs and the format step through the real shell: which directory they run in, with which
// arguments, and what a failure leaves. npm and oxfmt are stand-in executables on the PATH that log
// their working directory and arguments, so nothing is downloaded; the workflow runs them as it
// would the real ones.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorkflow, type FileTree } from "codemod/testing";

import { LAYOUT, PAGE, manifest } from "./harness.ts";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
const NPM_VERSION = "10.9.2";

/** A bin directory with logging npm and oxfmt, and the log they write. */
function fakeTools() {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-tools-"));
  const log = join(dir, "calls.log");
  const script = (name: string, body: string) => {
    const path = join(dir, name);
    writeFileSync(path, `#!/bin/sh\nprintf '%s\\t%s' "${name}" "$PWD" >> "${log}"\nfor a in "$@"; do printf '\\t%s' "$a" >> "${log}"; done\nprintf '\\n' >> "${log}"\n${body}\n`);
    chmodSync(path, 0o755);
    return path;
  };
  script("npm", `if [ "$1" = "--version" ]; then echo "\${FAKE_NPM_VERSION:-${NPM_VERSION}}"; exit 0; fi\nif [ -n "$FAKE_NPM_TOUCH_NPMRC" ] && [ "$1" = "install" ]; then echo "registry=https://example.com/" >> .npmrc; fi\nexit 0`);
  const oxfmt = script("oxfmt", `if [ -f "$FAKE_OXFMT_FAIL" ]; then echo "oxfmt failed" >&2; exit 3; fi\nfor f in "$@"; do printf '// formatted\\n' >> "$f"; done\nexit 0`);
  const calls = () =>
    existsSync(log)
      ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => line.split("\t"))
      : [];
  return { dir, log, oxfmt, calls, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Writes `tree` to a new directory, with node_modules/.bin/oxfmt linked to the fake one. */
function onDisk(tree: FileTree, oxfmt: string): string {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-target-"));
  for (const [path, text] of Object.entries(tree)) {
    if (typeof text !== "string") continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  symlinkSync(oxfmt, join(dir, "node_modules/.bin/oxfmt"));
  return dir;
}

/** An npm workspace with the app in a directory whose name has a space. */
const workspace = (extra: FileTree = {}): FileTree => ({
  "package.json": JSON.stringify({ name: "root", private: true, workspaces: ["apps/*"], packageManager: `npm@${NPM_VERSION}`, devDependencies: { oxfmt: "^0.45.0" }, scripts: { postinstall: "node scripts/setup.js" } }),
  "package-lock.json": JSON.stringify({ name: "root", lockfileVersion: 3, requires: true, packages: {} }),
  ".oxfmtrc.json": "{}\n",
  "apps/my app/package.json": manifest({ name: "web", scripts: { prepare: "prisma generate" } }),
  "apps/my app/app/layout.tsx": LAYOUT,
  "apps/my app/app/page.tsx": PAGE,
  ...extra,
});

async function run(target: string, params: Record<string, unknown> = {}, env: Record<string, string> = {}) {
  const saved = { ...process.env };
  Object.assign(process.env, env, { PATH: `${env.TOOLS}:${process.env.PATH}` });
  try {
    return await runWorkflow(WORKFLOW, { host: "quickjs", target, params: { app: "apps/my app", ...params } as never, capabilities: ["child_process"], keep: true });
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

/** The run's error: what the workflow threw (after a failed step, the finalize message), else the step's. */
const errorOf = (r: Awaited<ReturnType<typeof run>>) => r.error ?? r.steps.find((s) => s.error)?.error ?? "";
const marker = (dir: string) => JSON.parse(readFileSync(join(dir, "apps/my app/src/start/migration.json"), "utf8"));

test("installs run at the workspace root with lifecycle scripts skipped, the format step gets each written file, and the marker records the finish", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace(), tools.oxfmt);
  try {
    const r = await run(target, {}, { TOOLS: tools.dir });
    assert.equal(r.status, "succeeded", errorOf(r));
    const npm = tools.calls().filter(([name]) => name === "npm");
    // Every install runs where the lockfile is, the target's root (the copy the run works on).
    assert.deepEqual(npm.map(([, cwd, ...args]) => [cwd === r.dir || cwd === `/private${r.dir}`, ...args]), [
      [true, "--version"],
      [true, "ci", "--ignore-scripts"],
      [true, "install", "--ignore-scripts"],
      [true, "ci", "--ignore-scripts"],
    ]);
    const [formatter] = tools.calls().filter(([name]) => name === "oxfmt");
    const files = formatter!.slice(2);
    assert.ok(files.includes("apps/my app/vite.config.ts"), files.join(" | "));
    assert.ok(files.every((file) => existsSync(join(r.dir, file))), "each path is one argument, spaces and all");
    assert.equal(marker(r.dir).finalized, true);
    assert.deepEqual((r.output as { lifecycleScriptsSkipped: string[] }).lifecycleScriptsSkipped, [
      "package.json: postinstall (node scripts/setup.js)",
      "apps/my app/package.json: prepare (prisma generate)",
    ]);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

test("--param lifecycleScripts=true runs the installs with their scripts", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace(), tools.oxfmt);
  try {
    const r = await run(target, { lifecycleScripts: true }, { TOOLS: tools.dir });
    assert.equal(r.status, "succeeded", errorOf(r));
    assert.deepEqual(tools.calls().filter(([name, , arg]) => name === "npm" && arg !== "--version").map(([, , ...args]) => args), [["ci"], ["install"], ["ci"]]);
    assert.deepEqual((r.output as { lifecycleScriptsSkipped: string[] }).lifecycleScriptsSkipped, []);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

test("a package manager other than the version package.json pins stops the run before any install or write", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace(), tools.oxfmt);
  try {
    const r = await run(target, {}, { TOOLS: tools.dir, FAKE_NPM_VERSION: "11.16.0" });
    assert.notEqual(r.status, "succeeded");
    assert.match(errorOf(r), /package\.json declares npm@10\.9\.2, but npm 11\.16\.0 is the one on the PATH\. Nothing was installed or written/);
    assert.deepEqual(tools.calls().map(([name, , ...args]) => [name, ...args]), [["npm", "--version"]]);
    assert.deepEqual(Object.keys(r.changes), []);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

test("a child package of a workspace rooted outside the target stops before any install or write, saying to run at the root", async () => {
  const tools = fakeTools();
  const target = onDisk({
    "package.json": JSON.stringify({ name: "web", type: "module", dependencies: { next: "16.2.0", react: "catalog:", "react-dom": "catalog:", "@acme/ui": "workspace:*" } }),
    "app/layout.tsx": LAYOUT,
    "app/page.tsx": PAGE,
  }, tools.oxfmt);
  try {
    const r = await run(target, { app: "." }, { TOOLS: tools.dir });
    assert.notEqual(r.status, "succeeded");
    assert.match(errorOf(r), /a package of a workspace whose root is outside it \(react@catalog:, react-dom@catalog:, @acme\/ui@workspace:\*.*Run at the workspace root with --param app=/s);
    assert.deepEqual(tools.calls(), []);
    assert.deepEqual(Object.keys(r.changes), []);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

test("a format step that fails says what is written and how to finish; running again only finalizes, and formats", async () => {
  const tools = fakeTools();
  const fail = join(tools.dir, "fail");
  writeFileSync(fail, "");
  const target = onDisk(workspace(), tools.oxfmt);
  let second: string | null = null;
  try {
    const first = await run(target, {}, { TOOLS: tools.dir, FAKE_OXFMT_FAIL: fail });
    assert.notEqual(first.status, "succeeded");
    assert.match(errorOf(first), /The migration of apps\/my app is written \(\d+ files, listed in apps\/my app\/src\/start\/migration\.json\), but finalizing it stopped at "Format the files the migration wrote"/);
    assert.match(errorOf(first), /run the migration again on this tree; it sees the marker and only refreshes the lockfile, formats and checks/);
    assert.equal(marker(first.dir).finalized, false);
    assert.ok(existsSync(join(first.dir, "apps/my app/src/routes/__root.tsx")), "the migration stays written");

    rmSync(fail);
    const before = tools.calls().length;
    const again = await run(first.dir, {}, { TOOLS: tools.dir });
    second = again.dir;
    assert.equal(again.status, "succeeded", errorOf(again));
    assert.equal((again.output as { finalizedOnly?: boolean }).finalizedOnly, true);
    const calls = tools.calls().slice(before).map(([name, , ...args]) => [name, args[0]]);
    // No first install and no migration this time: the lockfile refresh, the format step and the frozen check.
    assert.deepEqual(calls.filter(([name]) => name === "npm").map(([, arg]) => arg), ["install", "ci"]);
    assert.ok(calls.some(([name]) => name === "oxfmt"), "the second run formats");
    assert.ok(calls.some(([name, arg]) => name === "npm" && arg === "ci"), "and checks a frozen install");
    assert.equal(marker(again.dir).finalized, true);
    assert.match(readFileSync(join(again.dir, "apps/my app/vite.config.ts"), "utf8"), /\/\/ formatted\n$/);
    rmSync(first.dir, { recursive: true, force: true });
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
    if (second) rmSync(second, { recursive: true, force: true });
  }
});

test("an install that changes the package manager's config stops; running again with acceptConfigChanges=true formats and checks the lockfile", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace(), tools.oxfmt);
  let dirs: string[] = [];
  try {
    const first = await run(target, {}, { TOOLS: tools.dir, FAKE_NPM_TOUCH_NPMRC: "1" });
    dirs.push(first.dir);
    assert.notEqual(first.status, "succeeded");
    assert.match(errorOf(first), /stopped at "Check the install left the package manager's config as it was": the install changed the package manager's config: \.npmrc/);
    assert.equal(marker(first.dir).finalized, false);
    const before = tools.calls().length;
    const again = await run(first.dir, { acceptConfigChanges: true }, { TOOLS: tools.dir });
    dirs.push(again.dir);
    assert.equal(again.status, "succeeded", errorOf(again));
    const calls = tools.calls().slice(before).map(([name, , arg]) => `${name} ${arg ?? ""}`.trim());
    assert.ok(calls.includes("oxfmt apps/my app/app.config.ts") || calls.some((c) => c.startsWith("oxfmt")), calls.join(", "));
    assert.ok(calls.includes("npm ci"), calls.join(", "));
    assert.equal(marker(again.dir).finalized, true);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

test("a TanStack Start app the workflow didn't write isn't taken for a migrated one", async () => {
  const tools = fakeTools();
  const target = onDisk({
    "package.json": JSON.stringify({ name: "start-app", type: "module", dependencies: { "@tanstack/react-start": "1.170.0" } }),
    "src/routes/__root.tsx": `import { createRootRouteWithContext } from "@tanstack/react-router";\nexport const Route = createRootRouteWithContext()({});\n`,
  }, tools.oxfmt);
  try {
    const r = await run(target, { app: undefined as never }, { TOOLS: tools.dir });
    assert.notEqual(r.status, "succeeded");
    assert.match(errorOf(r), /No Next\.js 16 app router app in the target/);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

// The PeaNUT new-user run: -t src, a folder inside the app.
test("run on a folder inside the app, it says to point -t at the directory with the app's package.json, and installs and writes nothing", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace(), tools.oxfmt);
  try {
    const r = await run(join(target, "apps/my app/app"), { app: undefined as never }, { TOOLS: tools.dir });
    assert.notEqual(r.status, "succeeded");
    assert.match(errorOf(r), /Point -t at the directory that holds the app's package\.json .* not at a folder inside the app/);
    assert.deepEqual(tools.calls(), []);
    assert.deepEqual(Object.keys(r.changes), []);
    assert.deepEqual(tools.calls(), []);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

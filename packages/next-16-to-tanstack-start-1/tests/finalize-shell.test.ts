// Installs and the format step through the real shell: which directory they run in, with which
// arguments, and what a failure leaves. npm and oxfmt are stand-in executables on the PATH that log
// their working directory and arguments, so nothing is downloaded; the workflow runs them as it
// would the real ones.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { FileTree } from "codemod/testing";

import { LAYOUT, PAGE, manifest, runWorkflow } from "./harness.ts";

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
  script("npm", `if [ "$1" = "--version" ]; then echo "\${FAKE_NPM_VERSION:-${NPM_VERSION}}"; exit 0; fi\nif [ -n "$FAKE_NPM_TOUCH_NPMRC" ] && [ "$1" = "install" ]; then echo "registry=https://example.com/" >> .npmrc; fi\nif [ -n "$FAKE_NPM_FAIL_CI" ] && [ "$1" = "ci" ]; then echo "frozen check failed" >&2; exit 5; fi\nexit 0`);
  script("yarn", `if [ "$1" = "--version" ]; then echo "4.9.2"; exit 0; fi\nexit 0`);
  script("pnpm", `if [ "$1" = "--version" ]; then echo "9.15.0"; exit 0; fi\nexit 0`);
  const oxfmt = script("oxfmt", `if [ -f "$FAKE_OXFMT_FAIL" ]; then echo "oxfmt failed" >&2; exit 3; fi\nfor f in "$@"; do case "$f" in *.json) ;; *) printf '// formatted\\n' >> "$f" ;; esac; done\nexit 0`);
  const prettier = script("prettier", `status=0
for f in "$@"; do
  case "$f" in
  --write) ;;
  */src/routes/__root.tsx)
    printf "[error] %s: Error: Can't resolve '@workspace/ui/dist/styles.css' in '/fixture'\\n" "$f" >&2
    printf '    at format (/fixture/node_modules/prettier-plugin-tailwindcss/dist/index.mjs:2:1)\\n' >&2
    status=2 ;;
  */vite.config.ts)
    if [ -n "$FAKE_PRETTIER_SYNTAX" ]; then
      printf '[error] %s: SyntaxError: Unexpected token\\n' "$f" >&2
      status=2
    else
      printf '// formatted\\n' >> "$f"
    fi ;;
  *.json|*.css) ;;
  *) printf '// formatted\\n' >> "$f";;
  esac
done
exit "$status"`);
  const calls = () =>
    existsSync(log)
      ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => line.split("\t"))
      : [];
  return { dir, log, oxfmt, prettier, calls, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Writes `tree` to a new directory, with its fake formatter installed. */
function onDisk(tree: FileTree, formatter: string, name = "oxfmt"): string {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-target-"));
  for (const [path, text] of Object.entries(tree)) {
    if (typeof text !== "string") continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  symlinkSync(formatter, join(dir, "node_modules/.bin", name));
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

test("a late default-mode blocker and independent source findings produce no install or app writes", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace({
    "apps/my app/next.config.mjs": 'export default { output: "export" };',
    "apps/my app/app/check.ts": 'import "next/dist/private";',
  }), tools.oxfmt);
  let dir: string | undefined;
  try {
    const result = await run(target, {}, { TOOLS: tools.dir, FAKE_NPM_TOUCH_NPMRC: "1" });
    dir = result.dir;
    assert.equal(result.status, "failed", errorOf(result));
    assert.deepEqual(result.changes, {});
    assert.deepEqual(tools.calls().map(([name, , verb]) => [name, verb]), [["npm", "--version"]]);
    assert.ok(!existsSync(join(dir, ".npmrc")));
    assert.ok(!existsSync(join(dir, "apps/my app/src/start/migration.json")));
    const report = (result.output as { report: { status: string; issues: { id: string }[] } }).report;
    assert.equal(report.status, "refused");
    assert.ok(report.issues.some(issue => issue.id === "static-export"));
    assert.ok(report.issues.some(issue => issue.id === "private-next-import"));
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

test("installs run at the workspace root with lifecycle scripts skipped, the format step gets each written file, and the marker records the finish", async () => {
  const tools = fakeTools();
  const target = onDisk(workspace({ "apps/my app/public/offline.html": "<p>Offline</p>" }), tools.oxfmt);
  try {
    const r = await run(target, {}, { TOOLS: tools.dir });
    assert.equal(r.status, "succeeded", errorOf(r));
    const npm = tools.calls().filter(([name]) => name === "npm");
    // Every install runs where the lockfile is, the target's root (the copy the run works on).
    assert.deepEqual(npm.map(([, cwd, ...args]) => [cwd === r.dir || cwd === `/private${r.dir}`, ...args]), [
      [true, "--version"],
      [true, "install", "--ignore-scripts"],
      [true, "ci", "--ignore-scripts"],
    ]);
    const [formatter] = tools.calls().filter(([name]) => name === "oxfmt");
    const files = formatter!.slice(2);
    assert.ok(files.includes("apps/my app/vite.config.ts"), files.join(" | "));
    // The report is written after the marker's list: the app's formatter gets it too, each file once.
    for (const file of ["apps/my app/src/start/REPORT.md", "apps/my app/src/start/report.json", "apps/my app/src/start/migration.json"])
      assert.equal(files.filter((given) => given === file).length, 1, `${file} in ${files.join(" | ")}`);
    assert.ok(files.every((file) => existsSync(join(r.dir, file))), "each path is one argument, spaces and all");
    assert.equal(marker(r.dir).finalized, true);
    const report = JSON.parse(readFileSync(join(r.dir, "apps/my app/src/start/report.json"), "utf8")) as {
      checks: { id: string; status: string }[];
      issues: { id: string; locations: { file: string }[] }[];
    };
    assert.equal(report.checks.find(check => check.id === "public-static-mime")?.status, "unavailable");
    assert.deepEqual(report.issues.find(issue => issue.id === "public-static-mime-proof")?.locations,
      [{ file: "apps/my app/public/offline.html" }]);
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
    assert.deepEqual(tools.calls().filter(([name, , arg]) => name === "npm" && arg !== "--version").map(([, , ...args]) => args), [["install"], ["ci"]]);
    assert.deepEqual((r.output as { lifecycleScriptsSkipped: string[] }).lifecycleScriptsSkipped, []);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

test("finalization applies configured quotes only to new support code, never authored or ignored code", async () => {
  const tools = fakeTools();
  const require = createRequire(import.meta.url);
  const configLoad = join(tools.dir, "eslint-loads.txt");
  const config = `
if (process.env.FAKE_ESLINT_LOAD_LOG) require("node:fs").appendFileSync(process.env.FAKE_ESLINT_LOAD_LOG, "loaded\\n");
module.exports = [
  { ignores: ["**/src/start/google-fonts.ts"] },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: require(${JSON.stringify(require.resolve("typescript-eslint"))}).parser },
    rules: { quotes: ["error", "single", { avoidEscape: true }] },
  },
];\n`;
  const authored = `export const note = "authored";\n`;
  const layout = `import { Inter } from "next/font/google";\nconst inter = Inter({ subsets: ["latin"] });\n${LAYOUT.replace("<body>", '<body className={inter.className}>')}`;
  const tree = workspace({
    "eslint.config.cjs": config,
    "apps/my app/app/layout.tsx": layout,
    "apps/my app/app/notes.ts": authored,
    "apps/my app/next.config.mjs": `export default { async headers() { return [{ source: "/demo", headers: [{ key: "x-witness", value: "authored" }] }]; } };\n`,
    // Use the real installed ESLint without giving the testing harness a
    // directory symlink or invoking a real fixture install.
    "node_modules/eslint/package.json": '{"main":"index.cjs"}',
    "node_modules/eslint/index.cjs": `module.exports = require(${JSON.stringify(require.resolve("eslint"))});`,
  });
  const pkg = JSON.parse(tree["package.json"]!);
  pkg.devDependencies.eslint = "^10";
  tree["package.json"] = JSON.stringify(pkg);
  const target = onDisk(tree, tools.oxfmt);
  const dirs: string[] = [];
  try {
    const env = { TOOLS: tools.dir, FAKE_ESLINT_LOAD_LOG: configLoad };
    const ordinary = await run(target, { reorderGeneratedImports: true }, env);
    dirs.push(ordinary.dir);
    assert.equal(ordinary.status, "succeeded", errorOf(ordinary));
    assert.ok(!existsSync(configLoad), "project config never runs without explicit ESLint permission");
    const paused = await run(target, { finalize: false, eslintGeneratedStyle: true }, env);
    dirs.push(paused.dir);
    assert.equal(paused.status, "succeeded", errorOf(paused));
    const resumed = await run(paused.dir, { eslintGeneratedStyle: true }, env);
    dirs.push(resumed.dir);
    assert.equal(resumed.status, "succeeded", errorOf(resumed));
    assert.ok(!existsSync(configLoad), "a marker-only retry does not establish generated provenance");
    const result = await run(target, { eslintGeneratedStyle: true }, env);
    dirs.push(result.dir);
    assert.equal(result.status, "succeeded", errorOf(result));
    const { ESLint } = require("eslint");
    const eslint = new ESLint({ cwd: result.dir });
    const lint = async (file: string) => (await eslint.lintText(
      readFileSync(join(result.dir, file), "utf8"), { filePath: file },
    ))[0].messages.map(({ ruleId }: { ruleId: string }) => ruleId);
    const notes = "apps/my app/app/notes.ts";
    const movedConfig = "apps/my app/app.config.ts";
    const generated = "apps/my app/src/start/action-args.ts";
    const ignored = "apps/my app/src/start/google-fonts.ts";
    assert.deepEqual(await lint(generated), []);
    assert.ok(existsSync(configLoad), "the opt-in really loaded the project's ESLint config");
    assert.ok((resumed.output as { flagged: { why: string }[] }).flagged.some(({ why }) => why.includes("marker-only finalization")));
    assert.deepEqual(await lint(notes), ["quotes"]);
    assert.ok((await lint(movedConfig)).includes("quotes"));
    assert.equal(readFileSync(join(result.dir, notes), "utf8"), authored);
    assert.match(readFileSync(join(result.dir, movedConfig), "utf8"), /value: "authored"/);
    assert.equal(readFileSync(join(result.dir, "eslint.config.cjs"), "utf8"), config);
    const style = (result.output as { finalize: { generatedStyle: { files: string[] } } }).finalize.generatedStyle;
    assert.ok(style.files.includes(generated));
    assert.ok(!style.files.includes(notes) && !style.files.includes(movedConfig) && !style.files.includes(ignored));
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

// The Sol review: an unpinned Yarn 4 repo without .yarnrc.yml took Yarn 1's --ignore-scripts, which
// Yarn 4 rejects. Its lockfile says which Yarn wrote it.
test("an unpinned Yarn repo whose lockfile is Yarn 2+'s installs with --mode=skip-build", async () => {
  const tools = fakeTools();
  const { "package-lock.json": _lock, ...tree } = workspace();
  const target = onDisk({
    ...tree,
    "package.json": JSON.stringify({ ...JSON.parse(tree["package.json"] as string), packageManager: undefined }),
    "yarn.lock": `# This file is generated by running "yarn install" inside your project.\n\n__metadata:\n  version: 8\n  cacheKey: 10c0\n`,
  }, tools.oxfmt);
  try {
    const r = await run(target, {}, { TOOLS: tools.dir });
    assert.equal(r.status, "succeeded", errorOf(r));
    assert.deepEqual(tools.calls().filter(([name]) => name === "yarn").map(([, , ...args]) => args.join(" ")), [
      "install --no-immutable --mode=skip-build",
      "install --immutable --mode=skip-build",
    ]);
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

// The fixture: the write step raised catalog entries in pnpm-workspace.yaml, which is also
// pnpm's config, and finalizing stopped on "an earlier install changed the package manager's config".
test("a catalog entry the migration raises in pnpm-workspace.yaml isn't taken for a config change an install made", async () => {
  const tools = fakeTools();
  const target = onDisk({
    "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0", devDependencies: { oxfmt: "^0.45.0" } }),
    "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\ncatalog:\n  react: ^19.2.3\n  react-dom: ^19.2.3\n",
    // Another package on the catalog: the repository keeps one React, so the entry is raised.
    "packages/ui/package.json": JSON.stringify({ name: "ui", dependencies: { react: "catalog:", "react-dom": "catalog:" } }),
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    ".oxfmtrc.json": "{}\n",
    "apps/web/package.json": manifest({ name: "web", dependencies: { next: "16.2.0", react: "catalog:", "react-dom": "catalog:" } }),
    "apps/web/app/layout.tsx": LAYOUT,
    "apps/web/app/page.tsx": PAGE,
  }, tools.oxfmt);
  try {
    const r = await run(target, { app: "apps/web" }, { TOOLS: tools.dir });
    assert.equal(r.status, "succeeded", errorOf(r));
    assert.match(readFileSync(join(r.dir, "pnpm-workspace.yaml"), "utf8"), /react: \^19\.2\.7/, "the migration raised the catalog entry");
    assert.equal(JSON.parse(readFileSync(join(r.dir, "apps/web/src/start/migration.json"), "utf8")).finalized, true);
    rmSync(r.dir, { recursive: true, force: true });
  } finally {
    tools.cleanup();
    rmSync(target, { recursive: true, force: true });
  }
});

test("the skipped scripts include every workspace package's and the prepare and prepublish family", async () => {
  const tools = fakeTools();
  const tree = workspace({
    "packages/db/package.json": JSON.stringify({ name: "db", scripts: { postinstall: "prisma generate" } }),
  });
  const root = JSON.parse(tree["package.json"] as string);
  root.workspaces = ["apps/*", "packages/*"];
  root.scripts = { ...root.scripts, prepublish: "tsc -b", preprepare: "echo pre", postprepare: "echo post" };
  const target = onDisk({ ...tree, "package.json": JSON.stringify(root) }, tools.oxfmt);
  try {
    const r = await run(target, {}, { TOOLS: tools.dir });
    assert.equal(r.status, "succeeded", errorOf(r));
    assert.deepEqual((r.output as { lifecycleScriptsSkipped: string[] }).lifecycleScriptsSkipped.sort(), [
      "apps/my app/package.json: prepare (prisma generate)",
      "package.json: postinstall (node scripts/setup.js)",
      "package.json: postprepare (echo post)",
      "package.json: preprepare (echo pre)",
      "package.json: prepublish (tsc -b)",
      "packages/db/package.json: postinstall (prisma generate)",
    ]);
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

test("missing Tailwind stylesheet skips only affected Prettier files and still finalizes", async () => {
  const tools = fakeTools();
  const tree = workspace({ ".prettierrc": '{"plugins":["prettier-plugin-tailwindcss"]}',
    "package.json": JSON.stringify({name:"root",private:true,workspaces:["apps/*"],
      devDependencies:{prettier:"3.8.1","prettier-plugin-tailwindcss":"0.7.2"}}),
  });
  const target = onDisk(tree, tools.prettier, "prettier");
  const dirs = [target];
  try {
    const r = await run(target, {}, { TOOLS: tools.dir });
    dirs.push(r.dir);
    assert.equal(r.status, "succeeded", errorOf(r));
    const output = (r.output as { finalize: { formatted: { formatter: string; formatted: boolean;
      skipped: { path: string; reason: string }[] } } }).finalize.formatted;
    assert.equal(output.formatter, "prettier");
    assert.equal(output.formatted, true);
    assert.deepEqual(output.skipped.map(x=>x.path), ["apps/my app/src/routes/__root.tsx"]);
    assert.match(output.skipped[0]!.reason, /@workspace\/ui\/dist\/styles\.css/);
    assert.doesNotMatch(readFileSync(join(r.dir,"apps/my app/src/routes/__root.tsx"),"utf8"), /\/\/ formatted/);
    assert.match(readFileSync(join(r.dir,"apps/my app/vite.config.ts"),"utf8"), /\/\/ formatted/);
    assert.equal(marker(r.dir).finalized, true);
    assert.equal(tools.calls().filter(([name,,arg])=>name==="npm"&&arg==="ci").length,1);

    const mixed = await run(target, {}, { TOOLS: tools.dir, FAKE_PRETTIER_SYNTAX:"yes" });
    dirs.push(mixed.dir);
    assert.notEqual(mixed.status,"succeeded");
    assert.match(errorOf(mixed), /Format the files the migration wrote/);
    assert.equal(marker(mixed.dir).finalized, false);

    const frozen = await run(target, { install: false }, { TOOLS: tools.dir, FAKE_NPM_FAIL_CI:"yes" });
    dirs.push(frozen.dir);
    assert.notEqual(frozen.status,"succeeded");
    assert.match(errorOf(frozen), /Check the refreshed lockfile passes a frozen install/);
    assert.equal(marker(frozen.dir).finalized, false);
  } finally {
    tools.cleanup();
    for(const dir of dirs) rmSync(dir,{recursive:true,force:true});
  }
});

test("a format failure leaves the written migration and rerunning only finalizes", async () => {
  const tools = fakeTools();
  const fail = join(tools.dir, "fail");
  writeFileSync(fail, "");
  const target = onDisk(workspace(), tools.oxfmt);
  let second: string | null = null;
  try {
    const first = await run(target, {}, { TOOLS: tools.dir, FAKE_OXFMT_FAIL: fail });
    assert.notEqual(first.status, "succeeded");
    assert.match(errorOf(first), /The migration of apps\/my app is written \(\d+ files, listed in apps\/my app\/src\/start\/migration\.json\), but finalizing it stopped at "Format the files the migration wrote"/);
    assert.match(errorOf(first), /run the migration again on this tree with --allow-dirty .* It reads the marker and only finalizes/s);
    // Undo names only the migration's files, never a blanket cleanup of the checkout.
    assert.match(errorOf(first), /To undo only the migration: git checkout -- apps\/my app\/app\/layout\.tsx apps\/my app\/package\.json package-lock\.json, and delete the files it created: apps\/my app\/src\/routes\/__root\.tsx/);
    assert.doesNotMatch(errorOf(first), /git checkout -- \. |git clean -fd/);
    assert.equal(marker(first.dir).finalized, false);
    assert.ok(existsSync(join(first.dir, "apps/my app/src/routes/__root.tsx")), "the migration stays written");

    rmSync(fail);
    const before = tools.calls().length;
    const again = await run(first.dir, {}, { TOOLS: tools.dir });
    second = again.dir;
    assert.equal(again.status, "succeeded", errorOf(again));
    assert.equal((again.output as { finalizedOnly?: boolean }).finalizedOnly, true);
    const calls = tools.calls().slice(before).map(([name, , ...args]) => [name, args[0]]);
    // The same preflight as a first run (the version check), then no first install and no migration:
    // the lockfile refresh, the format step and the frozen check.
    assert.deepEqual(calls.filter(([name]) => name === "npm").map(([, arg]) => arg), ["--version", "install", "ci"]);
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
    // A retry without the flag doesn't take the changed config as its starting point: the marker
    // recorded the config as the migration left it, and the retry stops before installing.
    const before0 = tools.calls().length;
    const unaccepted = await run(first.dir, {}, { TOOLS: tools.dir });
    dirs.push(unaccepted.dir);
    assert.notEqual(unaccepted.status, "succeeded");
    assert.match(errorOf(unaccepted), /stopped at "Check the package manager's config is as the migration left it": an earlier install changed the package manager's config: \.npmrc/);
    assert.deepEqual(tools.calls().slice(before0).map(([name, , arg]) => `${name} ${arg}`), ["npm --version"]);
    assert.equal(marker(unaccepted.dir).finalized, false);
    // The marker keeps a fingerprint of the config, not its text (an .npmrc can hold a token).
    assert.doesNotMatch(readFileSync(join(first.dir, "apps/my app/src/start/migration.json"), "utf8"), /registry=/);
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

/**
 * A tree whose migration is written but not finalized (the format step failed), and a retry of it
 * after `change` edits the tree: what the retry reported and which tools it ran.
 */
async function retryAfter(
  change: (dir: string) => void,
  options: { tree?: FileTree; params?: Record<string, unknown>; env?: Record<string, string>; target?: (dir: string) => string } = {},
) {
  const tools = fakeTools();
  const fail = join(tools.dir, "fail");
  writeFileSync(fail, "");
  const target = onDisk(options.tree ?? workspace(), tools.oxfmt);
  const dirs = [target];
  try {
    const first = await run(target, {}, { TOOLS: tools.dir, FAKE_OXFMT_FAIL: fail });
    dirs.push(first.dir);
    assert.notEqual(first.status, "succeeded");
    assert.equal(marker(first.dir).finalized, false);
    rmSync(fail);
    change(first.dir);
    const before = tools.calls().length;
    const again = await run(options.target?.(first.dir) ?? first.dir, options.params ?? {}, { TOOLS: tools.dir, ...options.env });
    dirs.push(again.dir);
    return { error: errorOf(again), status: again.status, calls: tools.calls().slice(before).map(([name, , ...args]) => `${name} ${args.join(" ")}`.trim()), dir: again.dir };
  } finally {
    tools.cleanup();
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
}

const MARKER = "apps/my app/src/start/migration.json";
const editMarker = (edit: (json: Record<string, unknown>) => void) => (dir: string) => {
  const json = JSON.parse(readFileSync(join(dir, MARKER), "utf8"));
  edit(json);
  writeFileSync(join(dir, MARKER), JSON.stringify(json, null, 2));
};

test("a retry makes the first run's preflight: a package manager of another version stops it before any install", async () => {
  const r = await retryAfter(() => {}, { env: { FAKE_NPM_VERSION: "11.16.0" } });
  assert.notEqual(r.status, "succeeded");
  assert.match(r.error, /package\.json declares npm@10\.9\.2, but npm 11\.16\.0 is the one on the PATH/);
  assert.deepEqual(r.calls, ["npm --version"]);
});

test("a retry at the app's directory, where the migration ran at the workspace root, is refused before anything runs", async () => {
  const r = await retryAfter(() => {}, { target: (dir) => join(dir, "apps/my app"), params: { app: undefined } });
  assert.notEqual(r.status, "succeeded");
  assert.match(r.error, /records a migration run with the target at a different root \(app "apps\/my app", where this run finds it at "\."\)\. Run again with -t at that root and --param app=apps\/my app/);
  assert.deepEqual(r.calls, []);
});

test("a marker that lists a file outside the app, or a non-path, or no files, is refused before any install or format", async () => {
  for (const [edit, why] of [
    [(json: Record<string, unknown>) => { (json.changed as string[]).push("README.md"); }, /lists files outside apps\/my app that the migration doesn't write \(README\.md\)/],
    [(json: Record<string, unknown>) => { (json.changed as unknown[]).push(42); }, /"changed" and "created" must be lists of paths/],
    [(json: Record<string, unknown>) => { json.changed = []; json.created = []; }, /it lists no files/],
    [(json: Record<string, unknown>) => { delete json.markerVersion; }, /written by an older version of this workflow/],
  ] as const) {
    const r = await retryAfter(editMarker(edit));
    assert.notEqual(r.status, "succeeded");
    assert.match(r.error, why);
    assert.deepEqual(r.calls, [], r.error);
  }
});

test("a marker that isn't JSON, or is gone, says how to repair it instead of 'no Next.js app'", async () => {
  const corrupt = await retryAfter((dir) => writeFileSync(join(dir, MARKER), "{ not json"));
  assert.match(corrupt.error, /migration\.json: isn't valid JSON .* Restore it from git \(git checkout -- apps\/my app\/src\/start\/migration\.json\)/);
  assert.deepEqual(corrupt.calls, []);
  const gone = await retryAfter((dir) => rmSync(join(dir, MARKER)));
  assert.match(gone.error, /apps\/my app has the stand-ins this workflow writes .* but no readable src\/start\/migration\.json/);
  assert.deepEqual(gone.calls, []);
});

test("a partly reverted tree (a file the migration created is gone) is refused before the formatter sees it", async () => {
  const r = await retryAfter((dir) => rmSync(join(dir, "apps/my app/src/routes/__root.tsx")));
  assert.match(r.error, /files the migration created are gone \(apps\/my app\/src\/routes\/__root\.tsx\)/);
  assert.ok(!r.calls.some((c) => c.startsWith("oxfmt") || c.startsWith("npm install")), r.calls.join(", "));
});

test("two migrations written but not finalized: a retry without --param app names both and finishes neither", async () => {
  const tree = workspace({
    "apps/admin/package.json": manifest({ name: "admin" }),
    "apps/admin/app/layout.tsx": LAYOUT,
    "apps/admin/app/page.tsx": PAGE,
  });
  const tools = fakeTools();
  const fail = join(tools.dir, "fail");
  writeFileSync(fail, "");
  const target = onDisk(tree, tools.oxfmt);
  const dirs = [target];
  try {
    const one = await run(target, {}, { TOOLS: tools.dir, FAKE_OXFMT_FAIL: fail });
    dirs.push(one.dir);
    const two = await run(one.dir, { app: "apps/admin" }, { TOOLS: tools.dir, FAKE_OXFMT_FAIL: fail });
    dirs.push(two.dir);
    assert.equal(JSON.parse(readFileSync(join(two.dir, "apps/admin/src/start/migration.json"), "utf8")).finalized, false);
    rmSync(fail);
    const before = tools.calls().length;
    const again = await run(two.dir, { app: undefined }, { TOOLS: tools.dir });
    dirs.push(again.dir);
    assert.notEqual(again.status, "succeeded");
    assert.match(errorOf(again), /2 migrations are written but not finalized: apps\/admin, apps\/my app\. Finish one at a time: run again with --param app=apps\/admin/);
    assert.deepEqual(tools.calls().slice(before), []);
  } finally {
    tools.cleanup();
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

// The target selection case: -t src, a folder inside the app.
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

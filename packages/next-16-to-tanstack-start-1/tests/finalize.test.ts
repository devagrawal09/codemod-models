// What runs around the migration by default: finding the app, installing dependencies before it,
// and finalizing after it (--param app, install=false and finalize=false change that). The install,
// format and ask steps are the engine's (dependencies().install(), languageServer().format(),
// choose()); their results are given here, so these check what the workflow asks of them and what
// it reports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree } from "codemod/testing";

import { LAYOUT, PAGE, manifest } from "./harness.ts";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

/** A pnpm monorepo with the app at apps/web and oxfmt set up at the root. */
const monorepo = (extra: FileTree = {}): FileTree => ({
  "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0", devDependencies: { oxfmt: "^0.45.0" } }),
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  ".oxfmtrc.json": "{}\n",
  "README.md": "# demo\n",
  "apps/web/package.json": manifest({ name: "web" }),
  "apps/web/app/layout.tsx": LAYOUT,
  "apps/web/app/page.tsx": PAGE,
  "apps/web/Dockerfile": "FROM node:22\nWORKDIR /app\nCOPY --from=build /app/apps/web/.next/standalone ./\nCMD [\"node\", \"apps/web/server.js\"]\n",
  ...extra,
});

const installed = (frozen: boolean) => ({ manager: "pnpm", version: "9.15.0", lockfile: "pnpm-lock.yaml", command: frozen ? "pnpm install --frozen-lockfile" : "pnpm install --no-frozen-lockfile", frozen, configChanges: [] });

const DOCKER_STEP = "Rewrite Dockerfiles to copy and start Nitro's .output instead of Next.js's standalone server";
const INSTALL_FIRST = "Install dependencies from the lockfile, so the modules tests import resolve";
const ASK_APP = "Ask which Next.js app to move to TanStack Start";
const FINALIZE = ["Install dependencies to refresh the lockfile", "Format the files the migration wrote", "Check the refreshed lockfile passes a frozen install"];

// The version check runs `pnpm --version`; given here, so the specs don't depend on the pnpm on the
// PATH of whoever runs them (tests/finalize-shell.test.ts runs it through the shell, on a stand-in).
const VERSION_CHECK = "Check the package manager is the version package.json declares (pnpm@9.15.0)";

const given = {
  [VERSION_CHECK]: { stdout: "9.15.0\n", stderr: "", exitCode: 0 },
  [INSTALL_FIRST]: installed(true),
  "Install dependencies to refresh the lockfile": installed(false),
  "Format the files the migration wrote": { formatter: "oxfmt", files: ["apps/web/vite.config.ts"] },
  "Check the refreshed lockfile passes a frozen install": installed(true),
};

const run = (target: FileTree, params: Record<string, string | boolean>, results: Record<string, unknown>) =>
  runWorkflow(WORKFLOW, { host: "quickjs", target, params: { app: "apps/web", ...params }, given: results as never });

const finalizeSteps = (r: Awaited<ReturnType<typeof run>>) => r.steps.filter((s) => FINALIZE.includes(s.label)).map((s) => s.label);
const labels = (r: Awaited<ReturnType<typeof run>>) => r.steps.map((s) => s.label);

test("with finalize=false and install=false, the migration installs and formats nothing and reports no finalize result", async () => {
  const r = await run(monorepo(), { install: false, finalize: false }, {});
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.deepEqual(finalizeSteps(r), []);
  assert.ok(!labels(r).includes(INSTALL_FIRST));
  assert.equal((r.output as Record<string, unknown>).finalize, undefined);
});

test("by default it installs from the lockfile before reading the app, and finalizes after the migration", async () => {
  const r = await run(monorepo(), {}, given);
  assert.equal(r.status, "succeeded", r.error ?? "");
  const all = labels(r);
  assert.ok(all.indexOf(INSTALL_FIRST) > all.indexOf("Find the app that uses Next.js's app router"));
  assert.ok(all.indexOf(INSTALL_FIRST) < all.indexOf("List the modules tests load, and which load them with next/navigation or next/link mocked"));
  assert.deepEqual(finalizeSteps(r), FINALIZE);
  assert.deepEqual(r.step(INSTALL_FIRST).result, installed(true));
});

test("finalize refreshes the lockfile, formats what the migration wrote, then checks a frozen install", async () => {
  const r = await run(monorepo(), { finalize: true }, given);
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.deepEqual(finalizeSteps(r), FINALIZE);
  assert.deepEqual((r.output as Record<string, unknown>).finalize, {
    lockfile: given["Install dependencies to refresh the lockfile"],
    sortedImports: null,
    formatted: given["Format the files the migration wrote"],
    frozenInstall: given["Check the refreshed lockfile passes a frozen install"],
  });
});

test("finalize reports sorted files or a skip flag and allows opting out", async () => {
  const target = monorepo({
    "apps/web/package.json": manifest({ devDependencies: { eslint: "^9", "eslint-plugin-simple-import-sort": "^12" } }),
  });
  const step = "Apply only the existing import-sort rule to files the migration wrote";
  const outcome = (result: unknown) => ({
    ...given,
    [step]: { stdout: `NEXT_IMPORT_SORT=${JSON.stringify(result)}\n`, stderr: "", exitCode: 0 },
  });
  const files = ["apps/web/vite.config.ts"];
  const sorted = await run(target, {}, outcome({ files }));
  assert.equal(sorted.status, "succeeded", sorted.error ?? "");
  assert.match((sorted.output as { summary: string }).summary, /Sorted imports in 1 migrated files:\n {2}apps\/web\/vite\.config\.ts/);
  const skipped = await run(target, {}, outcome({ files: [], skipped: "could not load config" }));
  assert.equal(skipped.status, "succeeded", skipped.error ?? "");
  assert.ok((skipped.output as { flagged: { why: string }[] }).flagged.some(({ why }) => why === "Import sorting skipped: could not load config"));
  const disabled = await run(target, { sortImports: false }, given);
  assert.equal(disabled.status, "succeeded", disabled.error ?? "");
  assert.ok(!labels(disabled).includes(step));
});

test("every writer reports its files, which is what the format step is given", async () => {
  const r = await run(monorepo(), { finalize: true }, given);
  assert.equal(r.status, "succeeded", r.error ?? "");
  const written = (label: string) => (r.step(label).result as { written: string[] }).written;
  assert.deepEqual(written("Write vite.config, app.config, server.ts and router.tsx from next.config"), [
    "apps/web/app.config.ts", "apps/web/vite.config.ts", "apps/web/src/server.ts",
    "apps/web/src/start/base-path-middleware.ts", "apps/web/src/router.tsx", "apps/web/src/start/server-function-pages.ts",
  ]);
  const writeStep = r.step("Write every planned change and update package.json's dependencies and scripts").result as { manifestsEdited: string[]; created: string[] };
  assert.deepEqual(writeStep.manifestsEdited, ["apps/web/package.json"]);
  assert.ok(writeStep.created.includes("apps/web/src/routes/__root.tsx") && !writeStep.created.includes("apps/web/package.json"));
  const routeFiles = written("Rewrite each page, layout and route handler as a TanStack Router file route");
  assert.ok(routeFiles.includes("apps/web/src/routes/__root.tsx") && routeFiles.includes("apps/web/app/layout.tsx"));
  assert.ok(written("Add stand-in modules for the next/* imports the app keeps").includes("apps/web/src/start/metadata.ts"));
  assert.deepEqual((r.output as { dockerfiles: string[] }).dockerfiles, ["apps/web/Dockerfile"]);
});

test("nothing is written until one step applies the migration", async () => {
  const r = await run(monorepo(), { install: false, finalize: false }, {});
  assert.equal(r.status, "succeeded", r.error ?? "");
  const before = await runWorkflow(WORKFLOW, { host: "quickjs", target: monorepo(), params: { app: "apps/web", install: false }, given: given as never, until: DOCKER_STEP });
  assert.equal(before.stoppedAt, DOCKER_STEP);
  assert.deepEqual(Object.keys(before.changes), []);
  assert.equal(r.changes["apps/web/Dockerfile"], "FROM node:22\nWORKDIR /app\nCOPY --from=build /app/apps/web/.output ./apps/web/.output\n# Next.js's server ran from the app's directory; process.cwd() reads expect it.\nWORKDIR /app/apps/web\nCMD [\"node\", \".output/server/index.mjs\"]\n");
});

test("a Dockerfile with comments is replaced whole (YAML's parse of it stops before the last newline)", async () => {
  const dockerfile = "FROM node:22 AS runner\nCOPY --from=build /app/apps/web/.next/standalone ./\n# Start the server (it listens on 3000)\nCMD [\"node\", \"apps/web/server.js\"]\n";
  const r = await run(monorepo({ "apps/web/Dockerfile": dockerfile }), { install: false, finalize: false }, {});
  assert.equal(r.status, "succeeded", r.error ?? r.steps.find((s) => s.error)?.error ?? "");
  assert.equal(r.changes["apps/web/Dockerfile"], "FROM node:22 AS runner\nCOPY --from=build /app/apps/web/.output ./apps/web/.output\n# Start the server (it listens on 3000)\nCMD [\"node\", \"apps/web/.output/server/index.mjs\"]\n");
});

test("a formatter whose bin is a symlink, as package managers install it, is found", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join, dirname } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "formatter-bin-"));
  for (const [path, text] of Object.entries(monorepo({ "node_modules/oxfmt/bin/oxfmt": "#!/usr/bin/env node\n" }))) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  mkdirSync(join(dir, "node_modules/.bin"));
  symlinkSync("../oxfmt/bin/oxfmt", join(dir, "node_modules/.bin/oxfmt"));
  const label = "Find the formatter the repository sets up at its root";
  const r = await runWorkflow(WORKFLOW, { host: "quickjs", target: dir, params: { app: "apps/web", install: false }, given: given as never, until: label });
  assert.deepEqual(r.step(label).result, { name: "oxfmt", bin: "./node_modules/.bin/oxfmt", args: [] });
});

test("the CSS it writes (fonts.css) goes to a formatter that reads CSS", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join, dirname } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "formatter-css-"));
  const layout = `import { Inter } from "next/font/google";\nconst inter = Inter({ subsets: ["latin"] });\n${LAYOUT.replace("<body>", "<body className={inter.className}>")}`;
  const tree = monorepo({ "apps/web/app/layout.tsx": layout, "node_modules/oxfmt/bin/oxfmt": `#!/bin/sh\necho "$@" > "${dir}/formatted.txt"\n` });
  for (const [path, text] of Object.entries(tree)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text, { mode: 0o755 });
  }
  mkdirSync(join(dir, "node_modules/.bin"));
  symlinkSync("../oxfmt/bin/oxfmt", join(dir, "node_modules/.bin/oxfmt"));
  const { [FINALIZE[1]!]: _format, ...installs } = given;
  const r = await runWorkflow(WORKFLOW, { host: "quickjs", target: dir, params: { app: "apps/web", install: false }, given: installs as never, until: FINALIZE[1] });
  assert.equal(r.step(FINALIZE[1]!).status, "succeeded", r.step(FINALIZE[1]!).error ?? "");
  const formatted = readFileSync(join(dir, "formatted.txt"), "utf8").trim().split(" ");
  assert.ok(formatted.includes("apps/web/src/start/next/fonts.css"), formatted.join(" "));
  assert.ok(formatted.includes("apps/web/vite.config.ts"));
});

const migrateTurbo = async (configs: Record<string, string>) => {
  const r = await run(monorepo(configs), { install: false, finalize: false }, {});
  assert.equal(r.status, "succeeded", r.error ?? r.steps.find((s) => s.error)?.error ?? "");
  return r;
};

test("the app's turbo.jsonc caches .output where it cached .next, editing only those entries: comments and layout stay", async () => {
  const before = `// Turbo settings for the web app
{
  "$schema": "https://turborepo.com/schema.json",
  "extends": ["//"], // the root's tasks
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      /* what the build leaves */
      "outputs": [
        ".next/**", // the server
        "!.next/cache/**",
        "public/runtime.js"
      ]
    },
    "dev": { "persistent": true }
  }
}
`;
  const r = await migrateTurbo({ "apps/web/turbo.jsonc": before });
  assert.equal(r.changes["apps/web/turbo.jsonc"], before.replace(`".next/**", // the server`, `".output/**", // the server`));
});

test("the root turbo.json: a shared task gets .output/** beside .next, the app's own task and $TURBO_ROOT$ paths to it are rewritten, other packages' tasks are left", async () => {
  const before = `// root Turbo config
{
  "tasks": {
    "build": {
      "outputs": [
        ".next/**",
        "!.next/cache/**",
        "dist/**"
      ]
    },
    "lint": { "outputs": ["!.next/cache/**"] },
    "@test/alpha#build": { "outputs": [".next/**"] },
    "web#build": { "outputs": [".next/**", "!.next/cache/**"] },
    "//#bundle": { "outputs": ["$TURBO_ROOT$/apps/web/.next/**", "$TURBO_ROOT$/apps/other/.next/**", ".next/**"] }
  }
}
`;
  const r = await migrateTurbo({ "turbo.json": before });
  const after = before
    .replace(`        ".next/**",\n        "!.next/cache/**",\n        "dist/**"`, `        ".next/**",\n        ".output/**",\n        "!.next/cache/**",\n        "dist/**"`)
    .replace(`"web#build": { "outputs": [".next/**", "!.next/cache/**"] }`, `"web#build": { "outputs": [".output/**", "!.next/cache/**"] }`)
    .replace(`"$TURBO_ROOT$/apps/web/.next/**"`, `"$TURBO_ROOT$/apps/web/.output/**"`);
  assert.equal(r.changes["turbo.json"], after);
});

test("a turbo.json that doesn't name the app's .next is left as it is", async () => {
  const r = await migrateTurbo({
    "turbo.json": JSON.stringify({ tasks: { build: { outputs: ["dist/**"] }, "@test/alpha#build": { outputs: [".next/**"] } } }),
  });
  assert.equal(r.changes["turbo.json"], undefined);
});

test("an app turbo.json that extends another package's config is flagged: its inherited outputs aren't checked", async () => {
  const r = await migrateTurbo({ "apps/web/turbo.json": JSON.stringify({ extends: ["//", "shared-config"], tasks: {} }) });
  const flagged = (r.output as { flagged: { file: string; why: string }[] }).flagged;
  assert.ok(flagged.some((f) => f.file === "apps/web/turbo.json" && /extends/.test(f.why)), JSON.stringify(flagged));
});

const migrationOnly = { install: false, finalize: false };
const runWithout = (target: FileTree, params: Record<string, unknown>, results: Record<string, unknown> = {}) =>
  runWorkflow(WORKFLOW, { host: "quickjs", target, params: { ...migrationOnly, ...params }, given: results as never });

test("the only Next.js app in a monorepo is found without --param app, and nothing is asked", async () => {
  const r = await runWithout(monorepo(), {});
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.ok(!labels(r).includes(ASK_APP));
  assert.equal((r.output as { app: string }).app, "apps/web");
});

test("with several Next.js apps the run asks which one, and moves the one picked", async () => {
  const target = monorepo({
    "apps/admin/package.json": manifest({ name: "admin" }),
    "apps/admin/app/layout.tsx": LAYOUT,
    "apps/admin/app/page.tsx": PAGE,
  });
  const r = await runWithout(target, {}, { [ASK_APP]: "apps/web" });
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.ok(labels(r).includes(ASK_APP));
  assert.equal((r.output as { app: string }).app, "apps/web");
  assert.equal(r.changes["apps/admin/package.json"], undefined);
});

test("--param app picks one of several apps without asking", async () => {
  const target = monorepo({
    "apps/admin/package.json": manifest({ name: "admin" }),
    "apps/admin/app/layout.tsx": LAYOUT,
    "apps/admin/app/page.tsx": PAGE,
  });
  const r = await runWithout(target, { app: "apps/admin" });
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.ok(!labels(r).includes(ASK_APP));
  assert.equal((r.output as { app: string }).app, "apps/admin");
});

test("a target with no Next.js app router app says what it looked for", async () => {
  const r = await runWithout({ "package.json": JSON.stringify({ name: "x" }), "src/index.ts": "export {};\n" }, {});
  assert.notEqual(r.status, "succeeded");
  const error = r.steps.find((s) => s.error)?.error ?? r.error ?? "";
  assert.match(error, /No Next\.js 16 app router app in the target/);
});

/** The tree after a run: `target` with the run's changes applied (null removes a file). */
const applied = (target: FileTree, changes: Record<string, string | null>): FileTree => {
  const out: FileTree = { ...target };
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) delete out[path];
    else out[path] = text;
  }
  return out;
};

test("a second run on the migrated app ends cleanly, says it looks migrated and what to do, and writes nothing", async () => {
  const first = await runWithout(monorepo(), {});
  assert.equal(first.status, "succeeded", first.error ?? "");
  const migrated = applied(monorepo(), first.changes);
  for (const params of [{}, { app: "apps/web" }]) {
    const second = await runWithout(migrated, params);
    assert.equal(second.status, "succeeded", second.steps.find((s) => s.error)?.error ?? second.error ?? "");
    const output = second.output as { alreadyMigrated: string[]; summary: string };
    assert.deepEqual(output.alreadyMigrated, ["apps/web"]);
    // finalize=false both times: written, not finalized, and this run doesn't finalize either.
    assert.match(output.summary, /^Nothing to do: this workflow already moved apps\/web \(written, not finalized\) to TanStack Start \(src\/start\/migration\.json in the app records it\)/);
    assert.match(output.summary, /restore the Next\.js app first/);
    assert.deepEqual(Object.keys(second.changes), []);
  }
});

// codemod-app: after apps/nextjs was migrated, a run without --param app moved on to apps/website.
test("after one app is migrated, a run without --param app names the other app instead of moving on to it", async () => {
  const twoApps = monorepo({
    "apps/admin/package.json": manifest({ name: "admin" }),
    "apps/admin/app/layout.tsx": LAYOUT,
    "apps/admin/app/page.tsx": PAGE,
  });
  const first = await runWithout(twoApps, { app: "apps/web" });
  assert.equal(first.status, "succeeded", first.error ?? "");
  const migrated = applied(twoApps, first.changes);
  const again = await runWithout(migrated, {});
  assert.equal(again.status, "succeeded", again.steps.find((s) => s.error)?.error ?? again.error ?? "");
  assert.match((again.output as { summary: string }).summary, /already moved apps\/web .*apps\/admin is a different Next\.js app: pass --param app=apps\/admin to migrate it\./s);
  assert.deepEqual(Object.keys(again.changes), []);
  const admin = await runWithout(migrated, { app: "apps/admin" });
  assert.equal(admin.status, "succeeded", admin.error ?? "");
  assert.ok(admin.changes["apps/admin/src/routes/__root.tsx"]);
});

test("a target with neither a Next.js app nor a migrated one still says what it looked for", async () => {
  const r = await runWithout({ "package.json": JSON.stringify({ name: "x", dependencies: { "@tanstack/react-start": "1.170.0" } }) }, {});
  assert.notEqual(r.status, "succeeded");
  assert.match(r.steps.find((s) => s.error)?.error ?? r.error ?? "", /No Next\.js 16 app router app in the target/);
});

test("an app whose src/server.ts or src/routes/ are its own stops before anything is written, naming them", async () => {
  const r = await runWithout(monorepo({
    ".gitignore": "apps/web/src/routes/\n",
    "apps/web/src/server.ts": "export const db = 1;\n",
    "apps/web/src/routes/users.ts": "export const users = [];\n",
  }), {});
  assert.notEqual(r.status, "succeeded");
  const error = r.steps.find((s) => s.error)?.error ?? r.error ?? "";
  assert.match(error, /apps\/web\/src\/routes\/users\.ts, apps\/web\/src\/server\.ts already exist where TanStack Start keeps/);
  assert.match(error, /nothing was written/);
  assert.deepEqual(Object.keys(r.changes), []);
});

test("a run that fails before the write step leaves every file as it was", async () => {
  // A route handler that exports no HTTP method fails the route step, after the plan and before anything is written.
  const r = await runWithout(monorepo({ "apps/web/app/api/empty/route.ts": "export const dynamic = \"force-dynamic\";\n" }), {});
  assert.notEqual(r.status, "succeeded");
  assert.match(r.steps.find((s) => s.error)?.error ?? r.error ?? "", /exports no HTTP method/);
  assert.deepEqual(Object.keys(r.changes), []);
});

// The README runs the package's folder (`codemod workflow run -w <package>`), which reads codemod.yaml:
// its engine line and its workflow. The other specs run workflow.ts directly.
test("the package's folder runs as the README runs it, through codemod.yaml", async () => {
  const r = await runWorkflow(fileURLToPath(new URL("..", import.meta.url)), { host: "quickjs", target: monorepo(), params: migrationOnly });
  assert.equal(r.status, "succeeded", r.steps.find((s) => s.error)?.error ?? r.error ?? "");
  assert.ok(r.changes["apps/web/src/routes/__root.tsx"]);
  assert.match(r.changes["apps/web/package.json"]!, /"@tanstack\/react-start"/);
});

// --param finalize=true. The install and format steps are the engine's (dependencies().install(),
// languageServer().format()); their results are given here, so these check what the workflow asks
// of them and what it reports.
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
const FINALIZE = ["Install dependencies to refresh the lockfile", "Format the files the migration wrote", "Check the refreshed lockfile passes a frozen install"];

const given = {
  "Install dependencies to refresh the lockfile": installed(false),
  "Format the files the migration wrote": { formatter: "oxfmt", files: ["apps/web/vite.config.ts"] },
  "Check the refreshed lockfile passes a frozen install": installed(true),
};

const run = (target: FileTree, params: Record<string, string | boolean>, results: Record<string, unknown>) =>
  runWorkflow(WORKFLOW, { host: "quickjs", target, params: { app: "apps/web", ...params }, given: results as never });

const finalizeSteps = (r: Awaited<ReturnType<typeof run>>) => r.steps.filter((s) => FINALIZE.includes(s.label)).map((s) => s.label);

test("without finalize, the migration installs and formats nothing and reports no finalize result", async () => {
  const r = await run(monorepo(), {}, {});
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.deepEqual(finalizeSteps(r), []);
  assert.equal((r.output as Record<string, unknown>).finalize, undefined);
});

test("finalize refreshes the lockfile, formats what the migration wrote, then checks a frozen install", async () => {
  const r = await run(monorepo(), { finalize: true }, given);
  assert.equal(r.status, "succeeded", r.error ?? "");
  assert.deepEqual(finalizeSteps(r), FINALIZE);
  assert.deepEqual((r.output as Record<string, unknown>).finalize, {
    lockfile: given["Install dependencies to refresh the lockfile"],
    formatted: given["Format the files the migration wrote"],
    frozenInstall: given["Check the refreshed lockfile passes a frozen install"],
  });
});

test("every writer reports its files, which is what the format step is given", async () => {
  const r = await run(monorepo(), { finalize: true }, given);
  assert.equal(r.status, "succeeded", r.error ?? "");
  const written = (label: string) => (r.step(label).result as { written: string[] }).written;
  assert.deepEqual(written("Write vite.config, app.config, server.ts and router.tsx from next.config"), ["apps/web/app.config.ts", "apps/web/vite.config.ts", "apps/web/src/server.ts", "apps/web/src/router.tsx"]);
  assert.deepEqual(r.step("Write every planned change and update package.json's dependencies and scripts").result, ["apps/web/package.json"]);
  const routeFiles = written("Rewrite each page, layout and route handler as a TanStack Router file route");
  assert.ok(routeFiles.includes("apps/web/src/routes/__root.tsx") && routeFiles.includes("apps/web/app/layout.tsx"));
  assert.ok(written("Add stand-in modules for the next/* imports the app keeps").includes("apps/web/src/start/next/link.tsx"));
  assert.deepEqual((r.output as { dockerfiles: string[] }).dockerfiles, ["apps/web/Dockerfile"]);
});

test("nothing is written until one step applies the migration", async () => {
  const r = await run(monorepo(), {}, {});
  assert.equal(r.status, "succeeded", r.error ?? "");
  const before = await runWorkflow(WORKFLOW, { host: "quickjs", target: monorepo(), params: { app: "apps/web" }, until: DOCKER_STEP });
  assert.equal(before.stoppedAt, DOCKER_STEP);
  assert.deepEqual(Object.keys(before.changes), []);
  assert.equal(r.changes["apps/web/Dockerfile"], "FROM node:22\nWORKDIR /app\nCOPY --from=build /app/apps/web/.output ./apps/web/.output\n# Next.js's server ran from the app's directory; process.cwd() reads expect it.\nWORKDIR /app/apps/web\nCMD [\"node\", \".output/server/index.mjs\"]\n");
});

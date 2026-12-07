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

const FINALIZE = ["Refresh the lockfile", "Format what the migration wrote", "Check a frozen install"];

const given = {
  "Refresh the lockfile": installed(false),
  "Format what the migration wrote": { formatter: "oxfmt", files: ["apps/web/vite.config.ts"] },
  "Check a frozen install": installed(true),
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
    lockfile: given["Refresh the lockfile"],
    formatted: given["Format what the migration wrote"],
    frozenInstall: given["Check a frozen install"],
  });
});

test("every step that writes reports its files, which is what the format step is given", async () => {
  const r = await run(monorepo(), { finalize: true }, given);
  assert.equal(r.status, "succeeded", r.error ?? "");
  const written = (label: string) => (r.step(label).result as { written: string[] }).written;
  assert.deepEqual(written("Replace next.config with app.config, vite.config and Start's entries"), ["apps/web/app.config.ts", "apps/web/vite.config.ts", "apps/web/src/server.ts", "apps/web/src/router.tsx"]);
  assert.deepEqual(written("Run Vite instead of the Next.js CLI in package.json scripts"), []);
  assert.deepEqual(written("Swap Next.js for TanStack Start in the dependencies"), ["apps/web/package.json"]);
  assert.ok(written("Write the file routes").includes("apps/web/src/routes/__root.tsx"));
  assert.ok(written("Write the file routes").includes("apps/web/app/layout.tsx"));
  assert.ok(written("Write stand-ins for the next/* modules").includes("apps/web/src/start/next/link.tsx"));
  assert.deepEqual((r.output as { dockerfiles: string[] }).dockerfiles, ["apps/web/Dockerfile"]);
});

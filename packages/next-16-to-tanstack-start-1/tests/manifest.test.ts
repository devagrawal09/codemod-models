// The app's package.json after the migration: what its scripts run and which versions its
// dependencies resolve to, including through a pnpm catalog.
import { test } from "node:test";
import assert from "node:assert/strict";

import { LAYOUT, PAGE, manifest, migrate, outputOf } from "./harness.ts";
import { runWorkflow } from "codemod/testing";
import { fileURLToPath } from "node:url";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

const SCRIPTS = {
  dev: "next dev --turbopack -p 3001",
  build: "next build --webpack",
  start: "next start -p 4000 -H 0.0.0.0",
  info: "next info",
  analyze: "npx next experimental-analyze",
  lint: "next lint && tsc --noEmit",
  profile: "next build --profile",
};

test("next dev, build and start scripts run Vite and Nitro with their options carried over or dropped", async () => {
  const out = await migrate({ "package.json": manifest({ scripts: SCRIPTS }) });
  const scripts = JSON.parse(out["package.json"]!).scripts;
  assert.equal(scripts.dev, "vite dev --port 3001");
  assert.equal(scripts.build, "vite build");
  assert.equal(scripts.start, "PORT=4000 HOST=0.0.0.0 node .output/server/index.mjs");
  assert.equal(scripts.profile, "vite build");
  for (const script of Object.values(scripts) as string[]) assert.doesNotMatch(script, /--webpack|--turbo/);
});

test("scripts that still run the Next.js CLI, or lost an option, are flagged", async () => {
  const { flagged } = await outputOf({ "package.json": manifest({ scripts: SCRIPTS }) });
  const scripts = flagged.filter((f) => f.file === "package.json" && f.why.startsWith("script ")).map((f) => f.why);
  assert.deepEqual(scripts.map((why) => why.split(":")[0]).sort(), ["script analyze", "script info", "script lint", "script profile"]);
  assert.ok(scripts.some((why) => /^script profile: next build --profile: no Vite or Nitro counterpart/.test(why)));
  assert.ok(scripts.some((why) => /^script info: it still runs the Next\.js CLI/.test(why)));
});

test("a catalog ref to React 18 isn't kept: the app declares the React Start needs, and the run says the catalog is older", async () => {
  const target = {
    "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0" }),
    "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\ncatalog:\n  react: ^18.3.1\n  react-dom: ^18.3.1\n  vite: ^8.0.0\n",
    "packages/ui/package.json": JSON.stringify({ name: "@acme/ui", dependencies: { react: "catalog:" }, devDependencies: { vite: "catalog:" } }),
    "apps/web/package.json": JSON.stringify({ name: "web", type: "module", dependencies: { next: "16.2.0", react: "catalog:", "react-dom": "catalog:", "@acme/ui": "workspace:*" } }),
    "apps/web/app/layout.tsx": LAYOUT,
    "apps/web/app/page.tsx": PAGE,
  };
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target, params: { install: false, finalize: false } });
  assert.equal(run.status, "succeeded", run.error ?? "");
  const pkg = JSON.parse(run.changes["apps/web/package.json"]!);
  assert.equal(pkg.dependencies.react, "19.2.7");
  assert.equal(pkg.dependencies["react-dom"], "19.2.7");
  assert.equal(pkg.dependencies["@acme/ui"], "workspace:*");
  // vite ^8 in the catalog is new enough: the app shares it.
  assert.equal(pkg.devDependencies.vite, "catalog:");
  const flagged = (run.output as { flagged: { file: string; why: string }[] }).flagged;
  assert.ok(flagged.some((f) => f.file === "apps/web/package.json" && /^react: its catalog entry is \^18\.3\.1, older than TanStack Start needs/.test(f.why)));
});

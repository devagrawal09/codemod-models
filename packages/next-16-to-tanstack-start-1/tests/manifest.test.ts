// The app's package.json after the migration: what its scripts run and which versions its
// dependencies resolve to, including through a pnpm catalog.
import { test } from "node:test";
import assert from "node:assert/strict";

import { LAYOUT, PAGE, manifest, migrate, outputOf, runWorkflow } from "./harness.ts";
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

test("new Query dependencies pin the adapter and its SSR peer to one QueryClient class", async () => {
  const out = await migrate({});
  const { dependencies } = JSON.parse(out["package.json"]!);
  assert.match(dependencies["@tanstack/react-query"], /^\d+\.\d+\.\d+$/);
  assert.equal(dependencies["@tanstack/query-core"], dependencies["@tanstack/react-query"]);
  const json = JSON.parse(manifest());
  json.dependencies["@tanstack/react-query"] = "^5.104.1";
  const existing = await migrate({ "package.json": JSON.stringify(json) });
  const kept = JSON.parse(existing["package.json"]!).dependencies;
  assert.equal(kept["@tanstack/react-query"], "^5.104.1");
  assert.equal(kept["@tanstack/query-core"], undefined);
});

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

// PeaNUT's start script is `node server.js`, Next.js's standalone server inside its Docker image.
test("a script that runs server.js is flagged when the app has no server.js of its own, and left alone when it has one", async () => {
  const scripts = { start: "node server.js", "start:prod": "NODE_ENV=production node ./server.js --port 3000" };
  const flagsOf = async (extra: Record<string, string>) =>
    (await outputOf({ "package.json": manifest({ scripts }), ...extra })).flagged.filter((f) => /runs server\.js/.test(f.why)).map((f) => f.why.split(" runs")[0]);
  assert.deepEqual(await flagsOf({}), ["script start", "script start:prod"]);
  assert.deepEqual(await flagsOf({ "server.js": "require('http').createServer().listen(3000);\n" }), []);
});

// The harness's run diff normalizes line endings, so these read the files the run left on disk.
test("package.json keeps its tabs, CRLF line endings and missing final newline, and a final newline isn't doubled", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join, dirname } = await import("node:path");
  const json = { name: "app", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" } };
  const cases: [string, string, (text: string) => void][] = [
    ["tabs, CRLF, no final newline", JSON.stringify(json, null, "\t").replace(/\n/g, "\r\n"), (text) => {
      assert.ok(text.includes('\r\n\t"dependencies": {\r\n\t\t"@tanstack/'), JSON.stringify(text.slice(0, 200)));
      assert.ok(text.includes('\t\t"@tanstack/react-start": "1.170.0",\r\n'), JSON.stringify(text));
      assert.doesNotMatch(text.replace(/\r\n/g, ""), /\n/);
      assert.ok(!text.endsWith("\n"));
    }],
    ["two spaces, LF, final newline", `${JSON.stringify(json, null, 2)}\n`, (text) => {
      assert.ok(text.endsWith("}\n") && !text.endsWith("\n\n"), JSON.stringify(text.slice(-10)));
      assert.doesNotMatch(text, /\r/);
    }],
  ];
  for (const [name, text, check] of cases) {
    const dir = mkdtempSync(join(tmpdir(), "manifest-style-"));
    const files: Record<string, string> = { "package.json": text, "app/layout.tsx": LAYOUT, "app/page.tsx": PAGE };
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), body);
    }
    const run = await runWorkflow(WORKFLOW, { host: "quickjs", target: dir, params: { install: false, finalize: false }, keep: true });
    try {
      assert.equal(run.status, "succeeded", run.error ?? "");
      check(readFileSync(join(run.dir, "package.json"), "utf8"));
    } catch (error) {
      throw new Error(`${name}: ${(error as Error).message}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      rmSync(run.dir, { recursive: true, force: true });
    }
  }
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

// A package beside the app declares a dependency the migration adds, at another major. The generated files need
// the version written, so nothing is aligned; a one-version-per-dependency check (often the root's postinstall)
// then fails, and the report says so as a finding that breaks the build.
test("a dependency the migration adds at another range than a package beside the app is reported, and only then", async () => {
  const workspace = (other: Record<string, string>) => ({
    "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@9.15.0" }),
    "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
    "apps/other/package.json": JSON.stringify({ name: "other", dependencies: other }),
    "apps/web/package.json": JSON.stringify({ name: "web", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" } }),
    "apps/web/app/layout.tsx": LAYOUT,
    "apps/web/app/page.tsx": PAGE,
  });
  type Out = { flagged: { file: string; why: string }[]; report: { issues: { id: string; severity: string; done: string; locations: { file: string }[]; options: { kind: string; what: string; where: string }[] }[] } };
  const split = await runWorkflow(WORKFLOW, { host: "quickjs", target: workspace({ srvx: "^0.12.5" }), params: { install: false, finalize: false } });
  assert.equal(split.status, "succeeded", split.error ?? "");
  const added = JSON.parse(split.changes["apps/web/package.json"]!).dependencies.srvx as string;
  const out = split.output as Out;
  const flag = out.flagged.find((f) => f.why.startsWith("two versions in the workspace:"));
  assert.equal(flag?.file, "apps/web/package.json");
  assert.ok(flag.why.includes(`srvx ${added} (apps/other/package.json has ^0.12.5)`), flag.why);
  assert.match(flag.why, /the install exits with an error/);
  const issue = out.report.issues.find((candidate) => candidate.id === "workspace-dependency-versions");
  // The report itself names the dependency, both versions and the other package, in its text and its JSON,
  // with the two fixes the user has. No check is named: the migration doesn't know which one the workspace runs.
  assert.deepEqual([issue?.severity, issue?.locations.map((location) => location.file)], ["breaks-build", ["apps/other/package.json", "apps/web/package.json"]]);
  assert.ok(issue.done.includes(`srvx: apps/web/package.json declares ${added}, apps/other/package.json declares ^0.12.5.`), issue.done);
  const fix = issue.options.find((option) => option.kind === "app" && option.what.startsWith("Ignore srvx in the workspace's one-version check, or align the other package:"));
  assert.ok(fix?.what.includes(`set srvx to ${added} in apps/other/package.json`), JSON.stringify(issue.options));
  assert.equal(fix.where, "apps/web/package.json, apps/other/package.json");
  assert.match(split.changes["src/start/REPORT.md"] ?? split.changes["apps/web/src/start/REPORT.md"] ?? "", /srvx: apps\/web\/package\.json declares [^\n]*apps\/other\/package\.json declares \^0\.12\.5/);
  // The other package is left as it was.
  assert.equal(split.changes["apps/other/package.json"], undefined);

  // Controls: the same range beside the app, and a package that has none of the added dependencies.
  for (const other of [{ srvx: added }, { "left-pad": "^1.3.0" }]) {
    const control = await runWorkflow(WORKFLOW, { host: "quickjs", target: workspace(other), params: { install: false, finalize: false } });
    assert.equal(control.status, "succeeded", control.error ?? "");
    const output = control.output as Out;
    assert.ok(!output.flagged.some((f) => f.why.startsWith("two versions in the workspace:")), JSON.stringify(other));
    assert.ok(!output.report.issues.some((candidate) => candidate.id === "workspace-dependency-versions"), JSON.stringify(other));
  }
});

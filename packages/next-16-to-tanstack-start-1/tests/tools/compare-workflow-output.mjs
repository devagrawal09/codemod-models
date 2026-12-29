// Byte-compare the workflow with a historical revision using the same CLI and models.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { fixtureApp, LAYOUT, manifest, PAGE, runFixture } from "../harness.ts";

const pkg = fileURLToPath(new URL("../../", import.meta.url));
const revision = process.argv[2];
if (!revision || process.argv.length !== 3) {
  console.error("Usage: node tests/tools/compare-workflow-output.mjs <baseline-revision>");
  process.exit(2);
}
const git = args => execFileSync("git", ["-c", "gc.auto=0", "-c", "maintenance.auto=false", ...args],
  { cwd: pkg, maxBuffer: 20 * 1024 * 1024 });
const repo = git(["rev-parse", "--show-toplevel"]).toString().trim();
const prefix = git(["rev-parse", "--show-prefix"]).toString().trim();
const baseline = mkdtempSync(join(tmpdir(), "workflow-before-"));
const initialInstall = "Install dependencies from the lockfile, so the modules tests import resolve";
const given = {
  "Check the package manager is the version package.json declares (pnpm@9.15.0)": { stdout: "9.15.0\n", stderr: "", exitCode: 0 },
  [initialInstall]: { stdout: "first install", stderr: "", exitCode: 0 },
  "Install dependencies to refresh the lockfile": { stdout: "refresh", stderr: "", exitCode: 0 },
  "Apply only the existing import-sort rule to files the migration wrote": {
    stdout: 'NEXT_IMPORT_SORT={"files":["apps/web/src/router.tsx"]}\n', stderr: "", exitCode: 0,
  },
  "Format the files the migration wrote": { formatter: "oxfmt", files: ["apps/web/vite.config.ts"] },
  "Check the refreshed lockfile passes a frozen install": { stdout: "frozen", stderr: "", exitCode: 0 },
};

function fixtureTree(name) {
  const dir = join(pkg, "tests/fixtures", name);
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name !== "expected.json")
    .map(entry => join(entry.parentPath, entry.name))
    .sort()
    .map(path => [path.slice(dir.length + 1), readFileSync(path, "utf8")]));
}

const finalizeApp = {
  // The pnpm workspace from finalize.test.ts, with a configured sorter as well.
  "package.json": JSON.stringify({
    name: "root", private: true, packageManager: "pnpm@9.15.0",
    devDependencies: { oxfmt: "^0.45.0", eslint: "^9.0.0", "eslint-plugin-simple-import-sort": "^12.0.0" },
  }),
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  ".oxfmtrc.json": "{}\n",
  "apps/web/package.json": manifest({ name: "web" }),
  "apps/web/app/layout.tsx": LAYOUT,
  "apps/web/app/page.tsx": PAGE,
  "apps/web/Dockerfile": "FROM node:22\nWORKDIR /app\nCOPY --from=build /app/apps/web/.next/standalone ./\nCMD [\"node\", \"apps/web/server.js\"]\n",
};

const fixtures = [
  ["dynamic routes and root params (app.test.ts)", fixtureApp({
    "app/layout.tsx": null,
    "app/page.tsx": null,
    "app/[locale]/layout.tsx": `import { locale } from "next/root-params";
export default async function Layout({ children }) {
  return <html lang={await locale()}><body>{children}</body></html>;
}`,
    "app/[locale]/[slug]/page.tsx": `import { getLocale } from "./query";
export default async function Page() { return <p>{await getLocale()}</p>; }`,
    "app/[locale]/[slug]/query.ts": `import { locale as getLocale } from "next/root-params"; export { getLocale };`,
    "app/[locale]/api/route.ts": `export const GET = () => new Response("ok");`,
  })],
  ["config, metadata and not-found (runtime-parity)", fixtureTree("runtime-parity")],
  ["Pages API with proxy (pages-api)", fixtureApp(fixtureTree("pages-api"))],
  ["named proxy export (app.test.ts)", fixtureApp({
    "proxy.ts": 'import { NextResponse } from "next/server";\nexport function proxy() {\n  return NextResponse.next();\n}\n',
  })],
  ["config spread flags (app.test.ts)", fixtureApp({
    "next.config.mjs": `import platform from "./platform.mjs";
const site = { basePath: "/docs", async redirects() { return []; } };
export default { ...site, ...platform, basePath: "/latest" };
`,
    "platform.mjs": "export default { trailingSlash: true };\n",
  })],
  ["router context test rewrite (router-tests.test.ts)", fixtureApp({
    "app/docs/crumbs.test.tsx": `import { render, screen } from "@testing-library/react";
import * as hooks from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { expect, test } from "vitest";
import { Crumbs } from "./crumbs";

test("shows the path", async () => {
  render(
    <hooks.PathnameContext.Provider value={"/docs/intro"}>
      <Crumbs />
      <Crumbs compact />
    </hooks.PathnameContext.Provider>,
  );
  expect(await screen.findByText("intro")).toBeTruthy();
});
`,
  })],
  ["workspace install, Docker, import sort and finalize (finalize.test.ts)", finalizeApp, { app: "apps/web" }, given],
];

function sortedTree(tree) {
  return Object.fromEntries(Object.entries(tree).sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1));
}

function sha(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function compare(label, beforeTree, afterTree, params, given) {
  // The initial install step was removed; give its shell result only to
  // versions that still declare it, without changing either run's params.
  const forWorkflow = workflow => {
    if (!given || !Object.hasOwn(given, initialInstall) || readFileSync(workflow, "utf8").includes(initialInstall)) return given;
    const copy = { ...given };
    delete copy[initialInstall];
    return copy;
  };
  const historicalWorkflow = join(baseline, "workflow.ts");
  const before = await runFixture(beforeTree, { workflow: historicalWorkflow, params, given: forWorkflow(historicalWorkflow) });
  const after = await runFixture(afterTree, { params, given: forWorkflow(join(pkg, "workflow.ts")) });
  for (const run of [before, after]) {
    assert.equal(run.status, "succeeded", `${label}: ${run.error ?? run.steps.find(s => s.error)?.error}`);
  }
  const snapshot = run => ({
    files: sortedTree(run.files),
    changes: sortedTree(run.changes),
    output: run.output,
    // The engine records where each AST edit was constructed. Moving helpers
    // changes that source location; the sandbox also uses a fresh target path.
    steps: JSON.parse(JSON.stringify(run.steps, (key, value) => {
      if (key !== "astEdit" || !value || typeof value.origin !== "string" || typeof value.file !== "string") return value;
      const dir = join(realpathSync(tmpdir()), relative(tmpdir(), run.dir));
      return { ...value, origin: "<workflow source location>", file: relative(dir, value.file) };
    })),
  });
  const a = snapshot(before);
  const b = snapshot(after);
  for (const key of Object.keys(a)) {
    const left = Buffer.from(JSON.stringify(a[key]));
    const right = Buffer.from(JSON.stringify(b[key]));
    if (!left.equals(right)) {
      let i = 0;
      while (i < left.length && i < right.length && left[i] === right[i]) i++;
      const excerpt = bytes => JSON.stringify(bytes.subarray(Math.max(0, i - 80), i + 160).toString());
      assert.fail(`${label}: ${key} changed at byte ${i}\nbefore: ${excerpt(left)}\nafter:  ${excerpt(right)}`);
    }
  }
  console.log(`identical  ${label}  (${Object.keys(before.changes).length} changes, ${before.steps.length} steps, sha256 ${sha(JSON.stringify(a)).slice(0, 12)})`);
  return [before.files, after.files];
}

try {
  // Take the tracked package source from one revision, not a list of today's imports.
  // Tests and documentation are not workflow source. Never fill holes from the
  // working tree: a missing historical dependency must fail module resolution.
  const entries = git(["ls-tree", "-r", "-z", "--full-tree", revision, "--", prefix])
    .toString().split("\0").filter(Boolean);
  for (const entry of entries) {
    const match = /^(\d+) (\w+) ([0-9a-f]+)\t([\s\S]+)$/.exec(entry);
    assert.ok(match, "invalid git tree entry");
    const [, mode, type, object, path] = match;
    assert.ok(path.startsWith(prefix), `unexpected path in tree: ${path}`);
    const name = path.slice(prefix.length);
    if (/^(?:tests|docs|registry)\//.test(name)) continue;
    assert.ok(type === "blob" && (mode === "100644" || mode === "100755"), `unsupported source entry: ${path}`);
    const dest = join(baseline, name);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, git(["cat-file", "blob", object]));
  }
  // Both runs intentionally resolve models and the CLI from the current
  // checkout's installation. Only the workflow package itself is historical.
  symlinkSync(join(repo, "node_modules"), join(baseline, "node_modules"), "dir");
  for (const [label, tree, params, results] of fixtures) {
    await compare(label, tree, tree, params, results);
  }
  const [before, after] = await compare("write unfinished marker", finalizeApp, finalizeApp,
    { app: "apps/web", install: false, finalize: false });
  const resumeGiven = { ...given };
  delete resumeGiven[initialInstall];
  await compare("resume finalization from the marker", before, after, { app: "apps/web" }, resumeGiven);
  console.log(`PASS: ${fixtures.length + 2} byte-identical file trees, change sets and outputs (including flags), plus matching step traces (AST edit locations normalized), versus ${revision}`);
} finally {
  rmSync(baseline, { recursive: true, force: true });
}

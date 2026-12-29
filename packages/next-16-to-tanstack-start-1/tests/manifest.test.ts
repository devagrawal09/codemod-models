// The app's package.json after the migration: what its scripts run and which versions its
// dependencies resolve to, including through a pnpm catalog.
import { test } from "node:test";
import assert from "node:assert/strict";

import { LAYOUT, PAGE, MIGRATION_ONLY, fixtureApp, manifest, migrate, outputOf, runFixture, runWorkflow } from "./harness.ts";
import type { MigrationReport } from "@codemod-models/migration-report";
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

test("a retained Next lint preset can resolve its parser from a development dependency", async () => {
  const config = `import vitals from "eslint-config-next/core-web-vitals";
export default [...vitals, { rules: { "no-unused-vars": "error" } }];`;
  const input = {
    "package.json": manifest({ devDependencies: { "eslint-config-next": "16.2.0" } }),
    "eslint.config.mjs": config,
  };
  const out = await migrate(input);
  const pkg = JSON.parse(out["package.json"]!);
  assert.equal(pkg.dependencies.next, undefined);
  assert.equal(pkg.devDependencies.next, "16.2.0");
  assert.equal(out["eslint.config.mjs"], undefined);
  const { flagged } = await outputOf(input);
  assert.ok(flagged.some((flag) => flag.file === "eslint.config.mjs" && /parser.*devDependency/.test(flag.why)));
});

test("retaining the parser does not advertise or replan an explicitly selected migrated app", async () => {
  const before = fixtureApp({
    "package.json": manifest({ devDependencies: { "eslint-config-next": "16.2.0" } }),
    "eslint.config.mjs": `import next from "eslint-config-next"; export default [...next];`,
  });
  const first = await runFixture(before);
  assert.equal(first.status, "succeeded", first.error);
  const after = Object.fromEntries(Object.entries({ ...before, ...first.changes }).filter(([, text]) => text !== null));
  for (const params of [MIGRATION_ONLY, { ...MIGRATION_ONLY, app: "." }]) {
    const run = await runFixture(after, { params });
    assert.equal(run.status, "succeeded", run.error);
    const result = run.output as { alreadyMigrated: string[]; summary: string };
    assert.deepEqual(result.alreadyMigrated, ["."]);
    assert.doesNotMatch(result.summary, /different Next\.js app/);
    assert.deepEqual(run.changes, {});
  }
});

test("a comment or TypeScript-only preset is not a dependency on Next's Babel parser", async () => {
  const out = await migrate({
    "package.json": manifest({ devDependencies: { "eslint-config-next": "16.2.0" } }),
    "eslint.config.mjs": `// import next from "eslint-config-next";
import ts from "eslint-config-next/typescript";
export default [...ts];`,
  });
  const pkg = JSON.parse(out["package.json"]!);
  assert.equal(pkg.dependencies.next, undefined);
  assert.equal(pkg.devDependencies.next, undefined);
});

test("the exported Next lint parser loads Next; type imports and mocks do not", async () => {
  for (const [source, keep] of [
    [`import parser from "eslint-config-next/parser"; export default [{ languageOptions: { parser } }];`, true],
    [`const parser = require("eslint-config-next/parser"); module.exports = [{ languageOptions: { parser } }];`, true],
    [`import type Parser from "eslint-config-next/parser"; export default [];`, false],
    [`vi.mock("eslint-config-next"); export default [];`, false],
  ] as const) {
    const out = await migrate({
      "package.json": manifest({ devDependencies: { "eslint-config-next": "16.2.0" } }),
      "eslint.config.ts": source,
    });
    const pkg = JSON.parse(out["package.json"]!);
    assert.equal(pkg.devDependencies.next, keep ? "16.2.0" : undefined, source);
  }
});

test("legacy parser declarations in files and package overrides retain Next without following comments or rule text", async () => {
  const parser = "eslint-config-next/parser";
  const overrides = [{ files: ["*.jsx"], parser }];
  const pkg = JSON.parse(manifest({ devDependencies: { "eslint-config-next": "16.2.0" } }));
  for (const [file, contents, keep] of [
    [".eslintrc.js", `module.exports = { parser: "${parser}" };`, true],
    [".eslintrc.cjs", `module.exports = { overrides: [{ files: ["*.jsx"], "parser": "${parser}" }] };`, true],
    [".eslintrc.cjs", `module.exports = { ...require("./base"), parser: "${parser}" };`, true],
    [".eslintrc.js", `module.exports = { settings: { parser: "${parser}" } };`, false],
    [".eslintrc.json", JSON.stringify({ overrides }), true],
    [".eslintrc.yml", `parser: '${parser}' # used`, true],
    [".eslintrc.yaml", `overrides:\n  - files: ["*.jsx"]\n    parser: ${parser}`, true],
    ["package.json", JSON.stringify({ ...pkg, eslintConfig: { overrides } }), true],
    [".eslintrc.yaml", `# parser: ${parser}\nrules:\n  example: "${parser}"`, false],
    [".eslintrc.json", JSON.stringify({ settings: { parser } }), false],
  ] as const) {
    const out = await migrate({ "package.json": JSON.stringify(pkg), [file]: contents });
    assert.equal(JSON.parse(out["package.json"]!).devDependencies.next, keep ? "16.2.0" : undefined, file);
  }
});

test("a package shell launcher still using the standalone tree gets a source-line warning, not shell edits", async () => {
  const input = {
    "package.json": manifest({ scripts: { start: "bash scripts/boot.sh", serve: "sh ./serve.sh" } }),
    "next.config.js": "export default { output: 'standalone' };",
    "scripts/boot.sh": '#!/bin/bash\nset -e\nSERVER_DIR=".next/standalone"\nexec node "$SERVER_DIR/server.js"\n',
    "serve.sh": '#!/bin/sh\n# node .next/standalone/server.js\necho ".next/standalone/server.js"\nnode .next/standalone/server.js\n',
  };
  const flags = (await outputOf(input)).flagged.filter((f) => f.file.endsWith(".sh"));
  assert.deepEqual(flags.map((f) => [f.file, f.line]), [["scripts/boot.sh", 3], ["serve.sh", 4]]);
  for (const flag of flags) assert.match(flag.why, /node \.output\/server\/index\.mjs/);
  const out = await migrate(input);
  assert.equal(out["serve.sh"], undefined);
  assert.equal(out["scripts/boot.sh"], undefined);
  assert.equal(JSON.parse(out["package.json"]!).scripts.start, "bash scripts/boot.sh");
  assert.match(out["src/start/REPORT.md"] ?? "", /node \.output\/server\/index\.mjs.*shutdown/);
});

test("launcher inspection stays inside the app and ignores unrelated arguments and comments", async () => {
  const input = {
    "package.json": manifest({ scripts: { start: "sh ./run.sh", unsafe: "sh ../external.sh", dynamic: "sh $FILE" } }),
    "run.sh": '# node .next/standalone/server.js\nnode tools/inspect.js .next/standalone/server.js\nexec node "$SERVER_PATH"\n',
  };
  assert.deepEqual((await outputOf(input)).flagged.filter((f) => f.file.endsWith(".sh")), []);
});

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

// `corepack node …` isn't a command corepack has, so corepack goes with the package manager it started.
test("corepack in front of a package manager's next command goes with it", async () => {
  const out = await migrate({ "package.json": manifest({ scripts: {
    start: "corepack pnpm next start -p 4000", build: "corepack pnpm exec next build", dev: "corepack yarn@4.6.0 next dev", setup: "corepack enable && pnpm next build", deps: "corepack pnpm install", npx: "corepack npx -y next start",
  } }) });
  const { start, build, dev, setup, deps, npx } = JSON.parse(out["package.json"]!).scripts;
  assert.deepEqual({ start, build, dev, setup, deps, npx }, {
    start: "PORT=4000 node .output/server/index.mjs", build: "vite build", dev: "vite dev", setup: "corepack enable && vite build", deps: "corepack pnpm install", npx: "node .output/server/index.mjs",
  });
});

test("a next command inside quotes keeps the closing one", async () => {
  const out = await migrate({ "package.json": manifest({ scripts: {
    hint: 'echo "next start needs a build"', both: 'concurrently "next dev -p 3001" "vitest"', e2e: "start-server-and-test 'next start -p 4000' 4000 test",
    two: 'concurrently "corepack pnpm next dev -p 3001" "next start -p 3002"', names: 'concurrently "next dev -p 3001" "node watch.js $DIR" && echo "${DONE} [ok]"', quoted: 'next start -H "0.0.0.0" -p 4000 && echo "ok"',
  } }) });
  const { hint, both, e2e, two, names, quoted } = JSON.parse(out["package.json"]!).scripts;
  assert.deepEqual({ hint, both, e2e, two, names, quoted }, {
    hint: 'echo "node .output/server/index.mjs"', both: 'concurrently "vite dev --port 3001" "vitest"', e2e: "start-server-and-test 'PORT=4000 node .output/server/index.mjs' 4000 test",
    two: 'concurrently "vite dev --port 3001" "PORT=3002 node .output/server/index.mjs"', names: 'concurrently "vite dev --port 3001" "node watch.js $DIR" && echo "${DONE} [ok]"', quoted: 'HOST="0.0.0.0" PORT=4000 node .output/server/index.mjs && echo "ok"',
  });
});

// Several of these come out broken. They are known limits (GAPS.md): a script that isn't simple gets what 0.1.1
// wrote, so that the ones 0.1.1 got right stay right. The second string is 0.1.1's output.
test("a script that isn't simple, or whose next command isn't plain text, comes out as 0.1.1 wrote it", async () => {
  const cases: Record<string, [string, string]> = {
    substitution: ["echo $(next build --webpack)", "echo $(vite build"],
    escaped: ["sh -c \"sh -c \\\"next start -p 4000\\\"\"", "sh -c \"sh -c \\\"PORT=4000\\\"\" node .output/server/index.mjs"],
    backtick: ["echo `next start -p 3`", "echo `PORT=3` node .output/server/index.mjs"],
    group: ["(cd web && next start -p 3000)", "(cd web && PORT=3000) node .output/server/index.mjs"],
    nested: ["sh -c \"run 'next dev -p 3' 'vitest'\"", "sh -c \"run 'vite dev --port 3'"],
    comment: ["next start -p 3000 # it's prod", "PORT=3000 node .output/server/index.mjs"],
    corepack: ["corepack pnpm next start # prod", "corepack node .output/server/index.mjs"],
    inner: ["echo \"$(next dev -H \"0.0.0.0\" -p 4)\"", "echo \"$(vite dev --host \"0.0.0.0\" --port 4)\""],
    joined: ["next start -p 3'0'00", "PORT=3'0'00 node .output/server/index.mjs"],
    paren: ["echo \\( && next start -p 3 # closing )", "echo \\( && PORT=3 node .output/server/index.mjs"],
    double: ["echo \\\" && next start -p 3 # closing \\\"", "echo \\\" && PORT=3 node .output/server/index.mjs"],
    single: ["echo \\' && next start -p 3 # closing \\'", "echo \\' && PORT=3 node .output/server/index.mjs"],
    lineDouble: ["echo before # \"\nnext start -p 3353 # \"", "echo before # \"\nPORT=3353 node .output/server/index.mjs"],
    lineSingle: ["echo before # '\nnext start -p 3354 # '", "echo before # '\nPORT=3354 node .output/server/index.mjs"],
    lineParen: ["echo before # (\nnext start -p 3355 # )", "echo before # (\nPORT=3355 node .output/server/index.mjs"],
    lineSubstitution: ["echo before # $(\nnext start -p 3356 # )", "echo before # $(\nPORT=3356 node .output/server/index.mjs"],
    apostrophe: ["echo \"next dev isn't up\" && echo \"it isn't\"", "echo \"vite dev && echo \"it isn't\""],
    pinDefault: ["corepack pnpm@${PNPM_FIXTURE_VERSION:=9.0.0} next start && echo \"$PNPM_FIXTURE_VERSION\"", "corepack pnpm@${PNPM_FIXTURE_VERSION:=9.0.0} node .output/server/index.mjs && echo \"$PNPM_FIXTURE_VERSION\""],
    pinRequired: ["corepack pnpm@${REQUIRED_VERSION:?set_VERSION} next start", "corepack pnpm@${REQUIRED_VERSION:?set_VERSION} node .output/server/index.mjs"],
    pinName: ["corepack pnpm@$PNPM_VERSION next start", "corepack pnpm@$PNPM_VERSION node .output/server/index.mjs"],
    optionName: ["corepack pnpm next start -p $PORT", "corepack PORT=$PORT node .output/server/index.mjs"],
    quotedName: ["concurrently \"next dev -p $PORT\" \"vitest\"", "concurrently \"vite dev --port $PORT\""],
    nestedOption: ["sh -c 'next start -p \"3380\"'", "sh -c 'PORT=\"3380\"' node .output/server/index.mjs"],
    assignment: ["CMD=\"next start -p 3\"; sh -c \"$CMD\"", "CMD=\"PORT=3\" node .output/server/index.mjs; sh -c \"$CMD\""],
    redirect: ["sh -c \"next start -p 3 > out.log\"", "sh -c \"PORT=3 node .output/server/index.mjs"],
  };
  const names = Object.keys(cases);
  const out = JSON.parse((await migrate({ "package.json": manifest({ scripts: Object.fromEntries(names.map((name) => [name, cases[name]![0]])) }) }))["package.json"]!).scripts;
  assert.deepEqual(Object.fromEntries(names.map((name) => [name, out[name]])), Object.fromEntries(names.map((name) => [name, cases[name]![1]])));
});

// the fixture's start script is `node server.js`, Next.js's standalone server inside its Docker image.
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

test("Playwright webServer reports the literal standalone command without changing setup or other servers", async () => {
  const file = "playwright.config.ts";
  const input = `import { defineConfig } from "@playwright/test";
export default defineConfig({
  webServer: [
    { command: "node mock.js" },
    { command:
      "npm run prepare-db && cp -r public .next/standalone/ && node .next/standalone/server.js" },
  ],
});`;
  const result = await runFixture(fixtureApp({ [file]: input }));
  assert.equal(result.status, "succeeded");
  assert.equal(result.changes[file], undefined);
  const report: MigrationReport = JSON.parse(String(result.changes["src/start/report.json"]));
  const issue = report.issues.find(entry => entry.id === "playwright-launcher");
  assert.ok(issue);
  assert.deepEqual(issue.locations.map(l => [l.file, l.line]), [[file, 6]]);
  assert.ok(issue.options.some(o => o.kind === "app" && o.what.includes("node .output/server/index.mjs")));
  assert.match(String(result.changes["src/start/REPORT.md"]), /playwright\.config\.ts:6/);
});

test("Playwright launcher checks are limited to static webServer commands", async () => {
  const file = "playwright.config.mjs";
  const input = `const other = {command: 'node .next/standalone/server.js'};
const unused = {webServer: other, nested: {webServer: {command: 'node .next/standalone/server.js'}}};
export default {
  // webServer: {command: 'node .next/standalone/server.js'},
  webServer: [{command: 'node .output/server/index.mjs', env: other}, {command: 'echo "setup; node .next/standalone/server.js"'}],
};`;
  const flags = (await outputOf({ [file]: input })).flagged;
  assert.ok(!flags.some(flag => flag.file === file));
});

test("Playwright webServer can set the port and name a workspace standalone entry", async () => {
  const file = "playwright.config.js";
  const input = `module.exports = { webServer: { command: 'PORT=3210 node .next/standalone/apps/site/server.js' } };`;
  const flags = (await outputOf({ [file]: input })).flagged;
  assert.equal(flags.filter(flag => flag.file === file && flag.line === 1).length, 1);
});

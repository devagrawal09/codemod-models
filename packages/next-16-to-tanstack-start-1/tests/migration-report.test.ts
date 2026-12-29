import { test } from "node:test";
import assert from "node:assert/strict";
import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, runFixture } from "./harness.ts";

type Output = { report: MigrationReport };

test("report points out early rejections and file-based manifest policy without claiming a proxy failure", async () => {
  const run = await runFixture(fixtureApp({
    "next.config.js": `export default {
      async headers() { return [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] }] }
    }`,
    "app/manifest.ts": `export default function manifest() { return { name: "Map" }; }`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.match(run.changes["src/routes/__root.tsx"] ?? "", /fileManifest\(undefined, "\/manifest\.webmanifest"\)/);
  const checks = (run.output as Output).report.checks;
  assert.match(checks.find(c => c.id === "early-response-headers")?.reason ?? "", /TRACE.*proxy/);
  assert.match(checks.find(c => c.id === "web-manifest")?.reason ?? "", /manifest.*Cache-Control.*OPTIONS/);
  const control = await runFixture(fixtureApp({}));
  assert.equal(control.status, "succeeded", control.error);
  assert.doesNotMatch(control.changes["src/routes/__root.tsx"] ?? "", /fileManifest/);
  assert.ok(!(control.output as Output).report.checks.some(c => ["early-response-headers", "web-manifest"].includes(c.id)));
});

test("self-hosting report distinguishes the default gzip policy, opt-out and unresolved setting", async () => {
  for (const [config, expected] of [
    ["", /gzip on/],
    ["export default { compress: true }", /gzip on/],
    ["export default { compress: false }", /gzip off/],
    ["export default { compress: process.env.MODE === 'small' }", /verify.*compress/i],
    ["const cfg = { compress: false }; cfg.compress = true; export default cfg", /verify.*compress/i],
    ["export default { compress: true, ...globalThis.settings }", /verify.*compress/i],
  ] as const) {
    const run = await runFixture(fixtureApp(config ? { "next.config.js": config } : {}));
    assert.equal(run.status, "succeeded", run.error);
    const check = (run.output as Output).report.checks.find(item => item.id === "response-compression");
    assert.equal(check?.status, "unavailable");
    const reason = check?.reason ?? "";
    assert.match(reason, expected);
    if (config === "export default { compress: false }") assert.doesNotMatch(reason, /compressPublicAssets|no longer compressed/);
    else assert.match(reason, /pages and JS\/CSS.*proxy or CDN.*compressPublicAssets.*Vary.*ETag.*304/i);
    if (config.includes("false")) assert.doesNotMatch(reason, /gzip on/);
    assert.match(run.changes?.["src/start/REPORT.md"] ?? "", /response-compression/);
  }
});

test("one refusal reports independent output, request protection, static deployment and source observations without writes", async () => {
  const run = await runFixture(fixtureApp({
    "src/router.tsx": "export const existing = true;",
    "next.config.ts": `import { withBotId } from "botid/next/config";
      export default withBotId({ output: "export" });`,
    "app/team/[id]/page.tsx": 'export default function Team() { return null; }',
    "app/test-import.ts": 'import "next/dist/internal";',
  }));
  assert.equal(run.status, "failed", String(run.error));
  assert.deepEqual(run.changes, {});
  const report = (run.output as Output).report;
  assert.equal(report.status, "refused");
  assert.ok(report.issues.some(issue => issue.id === "output-conflict" && issue.options.some(o => o.kind === "app" && o.what.includes("source imports"))));
  assert.ok(report.issues.some(issue => issue.id === "botid" && issue.locations[0]?.file === "next.config.ts"));
  assert.ok(report.issues.some(issue => issue.id === "static-export" && issue.options.some(o => o.kind === "workflow" && o.where.includes("migrateNextConfig"))));
  assert.ok(report.issues.some(issue => issue.id === "private-next-import" && issue.locations[0]?.file === "app/test-import.ts"));
  assert.ok(report.checks.some(check => check.id === "route-inventory" && check.status === "passed"));
  assert.ok(!Object.hasOwn(report, "routes"));
});

test("an unproved convention extension reports the config and every competing candidate", async () => {
  const files = fixtureApp({
    "next.config.ts": `import wrap from "./adapter";
export default wrap({});`,
    "adapter.ts": `export default function wrap(config) {
  return { ...config, pageExtensions: ["check.ts", "tsx"] };
}`,
    "middleware.ts": `export function middleware() { return new Response("ordinary"); }`,
    "middleware.check.ts": `export function middleware() { return new Response("alternate"); }`,
  });
  const run = await runFixture(files);
  assert.equal(run.status, "failed", String(run.error));
  assert.deepEqual(run.changes, {});
  const report = (run.output as Output).report;
  assert.equal(report.status, "refused");
  const issue = report.issues.find(entry => entry.id === "convention-extension-ownership");
  assert.deepEqual(issue?.locations.map(location => location.file).sort(), [
    "middleware.check.ts", "middleware.ts", "next.config.ts",
  ]);
  assert.ok(!report.issues.some(entry => entry.id === "migration-stopped"));
});

test("report-only on a supported source writes only the explicit JSON sidecar", async () => {
  const run = await runFixture(fixtureApp(), { params: { reportOnly: true, report: "compatibility.json" } });
  assert.equal(run.status, "succeeded", String(run.error));
  assert.deepEqual(Object.keys(run.changes), ["compatibility.json"]);
  const report = (run.output as Output).report;
  assert.equal(report.status, "planned");
  assert.deepEqual(JSON.parse(run.changes["compatibility.json"]!), report);
});

test("migration writes neutral options and affected route locations beside the marker, with no probe", async () => {
  const run = await runFixture(fixtureApp({
    "app/readme.md/route.ts": 'export function GET() { return new Response("# Readme"); }',
  }));
  assert.equal(run.status, "succeeded", String(run.error));
  const report = (run.output as Output).report;
  assert.equal(report.status, "migrated");
  assert.equal(report.source?.marker, "src/start/migration.json");
  assert.ok(!Object.hasOwn(report, "routes"));
  const issue = report.issues.find(i => i.id === "markdown-response");
  assert.equal(issue?.locations[0]?.route, "/readme.md");
  assert.ok(issue?.options.some(o => o.kind === "app" && o.where.includes("src/start/migration.json")));
  assert.ok(issue?.options.some(o => o.kind === "workflow"));
  assert.match(issue?.rerun.behavior ?? "", /does not replan/);
  for (const entry of report.issues) for (const key of ["next", "appChange", "workflowChange", "smallerChange"]) assert.ok(!Object.hasOwn(entry, key));
  assert.deepEqual(JSON.parse(run.changes["src/start/report.json"]!), report);
  assert.match(run.changes["src/start/REPORT.md"]!, /Migration report/);
  assert.ok(!Object.hasOwn(run.changes, "src/start/probe.mjs"));
  const marker = JSON.parse(run.changes["src/start/migration.json"]!) as { created: string[] };
  assert.ok(marker.created.includes("src/start/report.json"));
});

test("the migration report names bounded findings without leaking config values or calling .txt Markdown", async () => {
  const run = await runFixture(fixtureApp({
    ".gitignore": "/_next/\n",
    "public/robots.txt": "User-agent: *\nDisallow: /_next/\n",
    "next.config.mjs": 'export default { images: { remotePatterns: [{ hostname: "do-not-copy-config-value.invalid" }] }, "do-not-copy-custom-key": "also-not-in-report" }',
    "app/llms.txt/route.ts": 'import { readFile } from "node:fs/promises"; export async function GET(req: Request) { return new Response(await readFile(process.cwd() + "/content/" + new URL(req.url).searchParams.get("id") + ".mdx", "utf8")); }',
    "app/page.tsx": `export const preferredRegion = "sfo1";
export async function generateMetadata() { await Promise.resolve(); return { title: "Fixture" }; }
export default function Page() { async function save() { "use server"; } return <form action={save}><button>Save</button></form>; }`,
    "Dockerfile": "FROM node:22\nWORKDIR /app\nCOPY next.config.mjs ./\nRUN npm run build\nCMD [\"node\", \".next/standalone/server.js\"]\n",
  }));
  assert.equal(run.status, "succeeded", String(run.error));
  const { report, summary } = run.output as Output & { summary: string };
  const byId = new Map(report.issues.map(issue => [issue.id, issue]));
  assert.match(summary, /^Report: src\/start\/report\.json and src\/start\/REPORT\.md\./);
  assert.match(byId.get("next-config-option")?.done ?? "", /key: images/);
  const imageOptions = byId.get("next-config-option")?.options ?? [];
  assert.ok(imageOptions.some(option => option.kind === "workflow" &&
    /migrateNextConfig.*effective images member/.test(option.where) &&
    option.tradeoffs.some(value => value.includes("behaviorful effect lacks an exact"))));

  assert.doesNotMatch(JSON.stringify(report), /do-not-copy|also-not-in-report|sfo1/);
  assert.equal(byId.get("text-route-response")?.locations[0]?.route, "/llms.txt");
  assert.ok(!byId.has("markdown-response"));
  const expected = [
    ["metadata-flush-timing", "app/page.tsx"], ["server-action-boundary", "app/page.tsx"],
    ["preferred-region", "app/page.tsx"], ["runtime-file-input", "app/llms.txt/route.ts"],
    ["docker-deployment-input", "Dockerfile"], ["retained-next-asset-url", "public/robots.txt"],
    ["retained-next-asset-url", ".gitignore"],
  ];
  for (const [id, file] of expected) {
    const issue = byId.get(id!);
    assert.ok(issue?.locations.some(location => location.file === file), JSON.stringify(report.issues));
    assert.ok(issue.options.some(option => option.kind === "app"));
  }
});

test("the CLI summary points to both report files relative to the selected workspace root", async () => {
  const project = fixtureApp({ "package-lock.json": null });
  const run = await runFixture({
    "package.json": JSON.stringify({ name: "fixture-workspace", private: true, workspaces: ["apps/*"] }),
    "package-lock.json": '{"name":"fixture-workspace","lockfileVersion":3,"packages":{}}',
    ...Object.fromEntries(Object.entries(project).map(([file, text]) => ["apps/site/" + file, text])),
  }, { params: { app: "apps/site", install: false, finalize: false } });
  assert.equal(run.status, "succeeded", String(run.error));
  const { summary } = run.output as { summary: string };
  assert.match(summary, /^Report: apps\/site\/src\/start\/report\.json and apps\/site\/src\/start\/REPORT\.md\./);
  assert.ok(run.changes["apps/site/src/start/report.json"]);
  assert.ok(run.changes["apps/site/src/start/REPORT.md"]);
});

test("an authored output conflict can be fixed entirely in the original source, then rerun", async () => {
  const content = "export const authored = true;";
  const blocked = await runFixture(fixtureApp({ "src/router.tsx": content }));
  assert.equal(blocked.status, "failed", String(blocked.error));
  assert.deepEqual(blocked.changes, {});
  const first = (blocked.output as Output).report.issues.find(issue => issue.id === "output-conflict");
  assert.ok(first?.options.some(o => o.kind === "app" && o.what.includes("nonreserved directory")));
  const reshaped = await runFixture(fixtureApp({ "src/source-router.tsx": content }));
  assert.equal(reshaped.status, "succeeded", String(reshaped.error));
  assert.equal((reshaped.output as Output).report.status, "migrated");
  assert.equal(reshaped.changes["src/source-router.tsx"], undefined);
  assert.ok(reshaped.changes["src/router.tsx"]);
});

test("an existing explicit report destination still returns diagnostics and never writes project files", async () => {
  const run = await runFixture(fixtureApp(), {
    params: { report: "package.json", install: false, finalize: false },
  });
  assert.equal(run.status, "failed", String(run.error));
  assert.deepEqual(run.changes, {});
  const report = (run.output as Output).report;
  assert.equal(report.status, "refused");
  assert.ok(report.issues.some(issue => issue.id === "report-path"));
  assert.ok(report.checks.some(check => check.id === "route-inventory" && check.status === "passed"));
});

test("a finalized repeat run returns the recorded report without revisiting direct output edits", async () => {
  const before = fixtureApp({
    "app/team/[id]/page.tsx": 'export default function Team() { return null; }',
  });
  const first = await runFixture(before);
  assert.equal(first.status, "succeeded", String(first.error));
  const after = Object.fromEntries(Object.entries({ ...before, ...first.changes }).filter(([, text]) => text !== null));
  const marker = JSON.parse(after["src/start/migration.json"]!);
  after["src/start/migration.json"] = JSON.stringify({ ...marker, finalized: true });
  after["src/router.tsx"] += "\n// A local edit after migration.\n";
  const second = await runFixture(after);
  assert.equal(second.status, "succeeded", String(second.error));
  assert.deepEqual(second.changes, {});
  assert.deepEqual((second.output as Output).report, (first.output as Output).report);
});

test("a config wrapper whose Vite plugin serves its own routes is reported as plugin-served-routes, and only then", async () => {
  const headers = 'async headers() { return [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] }]; }';
  const run = await runFixture(fixtureApp({
    "next.config.ts": `import { withWorkflow } from "workflow/next";\nexport default withWorkflow({ ${headers} });\n`,
  }));
  assert.equal(run.status, "succeeded", String(run.error));
  const { report, flagged } = run.output as Output & { flagged: { file: string; why: string }[] };
  const issue = report.issues.find(candidate => candidate.id === "plugin-served-routes");
  assert.ok(issue, JSON.stringify(report.issues.map(candidate => candidate.id)));
  assert.deepEqual([issue.bucket, issue.severity, issue.locations.map(location => location.file)], ["verify", "changes-behavior", ["next.config.ts"]]);
  assert.match(issue.done, /proxy\.ts, redirects\(\), rewrites\(\) and Next's route-handler method answers \(405, automatic OPTIONS\) do not\. Plugin: workflow\/vite;/);
  assert.ok(issue.options.some(option => option.kind === "app"));
  const flag = flagged.find(candidate => candidate.why.startsWith("plugin-served routes:"));
  assert.deepEqual(flag?.file, "next.config.ts");
  assert.match(flag?.why ?? "", /next\.config's headers\(\) are on their responses/);
  assert.match(run.changes["vite.config.ts"] ?? "", /from "workflow\/vite"/);

  // Controls: the same config without the wrapper, and under a wrapper whose plugin serves no routes.
  for (const config of [
    `export default { ${headers} };\n`,
    `import createMDX from "@next/mdx";\nexport default createMDX({})({ ${headers} });\n`,
  ]) {
    const control = await runFixture(fixtureApp({ "next.config.ts": config }));
    assert.equal(control.status, "succeeded", String(control.error));
    const output = control.output as Output & { flagged: { why: string }[] };
    assert.ok(!output.report.issues.some(candidate => candidate.id === "plugin-served-routes"), config);
    assert.ok(!output.flagged.some(candidate => candidate.why.startsWith("plugin-served routes:")), config);
  }
});

test("unapplied fallback rewrites have a specific 404 warning in the migration report", async () => {
  const run = await runFixture(fixtureApp({
    "next.config.mjs": `export default { async rewrites() { return { fallback: [{ source: "/old", destination: "/new" }] }; } };`,
  }));
  const issue = (run.output as Output).report.issues.find(entry => entry.id === "fallback-rewrites");
  assert.match(issue?.done ?? "", /fallback rules.*404/);
});

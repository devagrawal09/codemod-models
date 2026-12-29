import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { fixtureApp, LAYOUT, manifest, PAGE, runFixture } from "./harness.ts";

async function output(config: string) {
  const run = await runFixture(fixtureApp({
    "next.config.ts": config,
    "app/posts/[id]/page.tsx": PAGE,
    "app/links.ts": `import type { Route as Path } from "next"; export type Post = Path<"/posts/1">;`,
    "app/exports.ts": `export type { Route } from "next";`,
  }));
  assert.equal(run.status, "succeeded");
  const source = run.changes!["src/start/metadata.ts"] as string;
  assert.match(source, /export type Route</);
  const flags = (run.output as { flagged: { why: string }[] }).flagged.filter(f => f.why.startsWith("Route from"));
  return { source, flags };
}

// The same generic probe run against Next 16's own typegen declarations.
function check(source: string, invalid: boolean) {
  const check = `declare function accept<T extends string>(path: Route<T>): void;
accept("/"); accept("/posts/123"); accept("/posts/123?q=blue"); accept("#more");
${invalid ? "// @ts-expect-error no such page" : ""}
accept("/not-a-real-page");
${invalid ? "// @ts-expect-error one segment only" : ""}
accept("/posts/a/b");
// @ts-expect-error numbers are not routes, even before typegen
accept(1);`;
  const options = { noEmit: true, strict: true, types: [], skipLibCheck: true };
  const host = ts.createCompilerHost(options);
  const read = host.readFile;
  host.readFile = path => path === "check.ts" ? `${source.slice(source.indexOf("// Next Route contract"))}\n${check}` : read(path);
  const program = ts.createProgram(["check.ts"], options, host);
  assert.deepEqual(ts.getPreEmitDiagnostics(program).map(d => d.messageText), []);
}

test("Route keeps the checked page set or explicitly reports the pre-typegen fallback once", async () => {
  const strict = await output("export default { typedRoutes: true };");
  assert.deepEqual(strict.flags, []);
  check(strict.source, true);
  for (const config of ["export default { typedRoutes: false };", `export default { typedRoutes: true, async rewrites() { return rules(); } };`]) {
    const loose = await output(config);
    assert.equal(loose.flags.length, 1);
    assert.match(loose.flags[0]!.why, /not checked against/);
    check(loose.source, false);
  }
});

test("Route-only migrations remove explicit stale Next declarations, not unrelated roots", async () => {
  const run = await runFixture(fixtureApp({
    "tsconfig.json": JSON.stringify({ files: ["app/page.tsx", "next-env.d.ts", ".next/types/link.d.ts", "app/../.next/dev/types/link.d.ts", "./extra.d.ts"] }),
    "next-env.d.ts": 'import "./.next/types/link.d.ts";',
    "extra.d.ts": "interface Extra {}",
    "next.config.ts": "export default { typedRoutes: true };",
    "app/page.tsx": `import type { Route } from "next";\nexport const href: Route = "/";\n${PAGE}`,
  }));
  assert.equal(run.status, "succeeded");
  assert.match(run.changes!["src/start/metadata.ts"] as string, /export type Route</);
  assert.equal(run.changes!["src/start/route-props.d.ts"], undefined);
  assert.deepEqual(JSON.parse(run.changes!["tsconfig.json"] as string).files, ["app/page.tsx", "./extra.d.ts"]);
});

function physicalFixture(input: Record<string, string>, links: Record<string, string> = {}, ignored: string[] = []) {
  const temp = mkdtempSync(join(tmpdir(), "next-physical-routes-"));
  const target = join(temp, "fixture");
  try {
    execFileSync("git", ["-c", "gc.auto=0", "-c", "maintenance.auto=false", "init", "-q", "--template=", target]);
    for (const [path, text] of Object.entries(input)) {
      mkdirSync(dirname(join(target, path)), { recursive: true });
      writeFileSync(join(target, path), text);
    }
    for (const [path, to] of Object.entries(links)) {
      mkdirSync(dirname(join(target, path)), { recursive: true });
      symlinkSync(to, join(target, path));
    }
    if (ignored.length) {
      const matched = execFileSync("git", ["-C", target, "check-ignore", "--", ...ignored], { encoding: "utf8" });
      assert.deepEqual(matched.trim().split("\n"), ignored);
    }
    const cli = process.env.CODEMOD_BINARY ?? fileURLToPath(new URL("../../../node_modules/.bin/codemod", import.meta.url));
    const stdout = execFileSync(cli, [
      "workflow", "run", "-w", fileURLToPath(new URL("..", import.meta.url)), "-t", target, "--param", "install=false", "--param", "finalize=false",
      "--allow-dirty", "--no-interactive", "--disable-analytics", "--format", "jsonl",
    ], {
      encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, HOME: temp, XDG_CONFIG_HOME: join(temp, "config"),
        XDG_DATA_HOME: join(temp, "data"), XDG_CACHE_HOME: join(temp, "cache") },
    });
    const finished = stdout.trim().split("\n").map(line => JSON.parse(line)).find(event => event.event === "run_finished");
    assert.ok(finished?.output?.flagged, stdout);
    return {
      source: readFileSync(join(target, "src/start/metadata.ts"), "utf8"),
      emitted: readdirSync(join(target, "src/routes"), { recursive: true }) as string[],
      warnings: (finished.output as { flagged: { why: string }[] }).flagged.filter(flag => flag.why.includes("not migrated: ignored or linked")),
    };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

test("omitted App Router links share one warning and open Route; inventoried Git-ignored sources do not warn", () => {
  const ignored = ["app/generated/page.tsx", "app/globbed/page.tsx", "app/nested/page.tsx", "app/excluded/page.tsx", "app/linked/page.tsx"];
  const run = physicalFixture(fixtureApp({
    ".gitignore": "/app/generated/\n/app/globbed/**\n",
    "app/.gitignore": "/nested/page.tsx\n/linked/page.tsx\n",
    ".git/info/exclude": "/app/excluded/page.tsx\n",
    "next.config.ts": "export default { typedRoutes: true };",
    "route-types.ts": 'export type { Route } from "next";',
    "linked-source/page.tsx": PAGE,
    "app/generated/page.tsx": PAGE,
    "app/globbed/page.tsx": PAGE,
    "app/nested/page.tsx": PAGE,
    "app/excluded/page.tsx": PAGE,
  }), { "app/linked/page.tsx": "../../linked-source/page.tsx", "app/v1.2": "../linked-source",
    ...Object.fromEntries(["build", "dist", "out", "coverage"].map(dir => [`app/${dir}/page.tsx`, "../../linked-source/page.tsx"])) }, ignored);
  assert.equal(run.warnings.length, 1);
  // Older engines enumerate ignored files. Compare to actual output, not the engine version.
  const missing = ignored.filter(file => !run.emitted.some(path => path.startsWith(file.split("/")[1]!)));
  missing.push("app/v1.2", ...["build", "dist", "out", "coverage"].map(dir => `app/${dir}/page.tsx`));
  assert.equal(run.warnings[0]!.why.split(" not migrated: ignored or linked")[0], missing.sort().join(", "));
  assert.match(run.source, /export type Route<Path = unknown>/);
  assert.ok(!run.emitted.some(path => path.startsWith("linked")), JSON.stringify(run.emitted));
});

test("private, output, inactive and wrong-extension convention links do not open Route", () => {
  const run = physicalFixture(fixtureApp({
    ".gitignore": "/src/app/\n/app/**\n!/app/page.tsx\n!/app/layout.tsx\n",
    "next.config.ts": "export default { typedRoutes: true };",
    "route-types.ts": 'export type { Route } from "next";',
    "linked-source.tsx": PAGE,
  }), Object.fromEntries([
    "app/_private/page.tsx",
    "app/nested/.next/page.tsx",
    "app/nested/.output/page.tsx",
    "app/nested/node_modules/page.tsx",
    "app/example/page.mdx",
    "app/example/page.test.tsx",
    "app/example/global-error.tsx",
    "src/app/inactive/page.tsx",
  ].map(path => [path, "../".repeat(path.split("/").length - 1) + "linked-source.tsx"])));
  assert.deepEqual(run.warnings, []);
  assert.match(run.source, /export type Route<T extends string/);
});

test("physical src/app convention warnings match the whole configured extension", () => {
  const run = physicalFixture({
    "package.json": manifest(),
    "next.config.ts": 'export default { typedRoutes: true, pageExtensions: ["entry.tsx"] };',
    "src/app/layout.entry.tsx": LAYOUT,
    "src/app/page.entry.tsx": PAGE,
    "src/route-types.ts": 'export type { Route } from "next";',
  }, {
    "src/app/linked/page.entry.tsx": "../page.entry.tsx",
    "src/app/linked/layout.tsx": "../layout.entry.tsx",
  });
  assert.equal(run.warnings.length, 1);
  assert.match(run.warnings[0]!.why, /^src\/app\/linked\/page\.entry\.tsx not migrated:/);
});

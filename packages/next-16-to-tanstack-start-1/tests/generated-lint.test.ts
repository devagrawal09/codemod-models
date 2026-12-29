// What the workflow writes passes a strict app's lint and Prettier's check on its Markdown and JSON.
// tests/tools/lint-generated.mjs has the rule sets and checks every fixture of the suite after it ran (npm test);
// these are the shapes a migrated app's own lint reported, each of which fails without its fix.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";
import { renderReport, type MigrationReport } from "@codemod-models/migration-report";
import { jsonFileText } from "../migration/shared.ts";
import { migrate } from "./harness.ts";
// @ts-expect-error A plain .mjs tool without types.
import { checkGenerated } from "./tools/lint-generated.mjs";

const CLIENT_PAGE = `"use client";
export default function Page() {
  return <p>client</p>;
}
`;
const SECTION_LAYOUT = `export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <section>{children}</section>;
}
`;
const BOUNDARY = `export default function Boundary() {
  return <p>boundary</p>;
}
`;

/** Lint and format-check what a migration created (not the files it edited in place, which are the fixture's own). */
async function problemsIn(changes: Record<string, string | null>, only = /^(?:src\/|vite\.config\.ts$)/): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), "next-start-generated-test-"));
  try {
    const created = (JSON.parse(changes["src/start/migration.json"] ?? "{}") as { created?: string[] }).created ?? [];
    for (const path of [...created, "src/start/migration.json"]) {
      const text = changes[path];
      if (typeof text !== "string" || !only.test(path)) continue;
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    return ((await checkGenerated(dir)) as { problems: string[] }).problems;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("route files import and bind only what they use", async () => {
  const changes = await migrate({
    // The not-found boundary of a route group's layout belongs to that layout's route, not to the pages under it.
    "app/(members)/layout.tsx": SECTION_LAYOUT,
    "app/(members)/not-found.tsx": BOUNDARY,
    "app/(members)/teams/[team]/settings/layout.tsx": SECTION_LAYOUT,
    // A client page with loading.tsx under it renders no deferred result, so it has no use for that boundary's import.
    "app/(members)/teams/[team]/settings/profile/page.tsx": CLIENT_PAGE,
    "app/(members)/teams/[team]/settings/profile/loading.tsx": BOUNDARY,
    // A server page there streams, and its deferred result does render it.
    "app/(members)/teams/[team]/settings/billing/page.tsx": `export default async function Page() {\n  return <p>billing</p>;\n}\n`,
    "app/(members)/teams/[team]/settings/billing/loading.tsx": BOUNDARY,
    // A page that takes no props under a dynamic segment reads no params.
    "app/blog/[slug]/page.tsx": `export default function Page() {\n  return <p>post</p>;\n}\n`,
    // "/data/" is this route's id, not a read of the handler's data.
    "app/data/page.tsx": `export default function Page() {\n  return <p>data</p>;\n}\n`,
    "app/data/not-found.tsx": BOUNDARY,
    // The bare URL of an optional catch-all on a client page reads neither params nor search.
    "app/optional/[[...parts]]/page.tsx": `"use client";\nexport default function Page({ params }: { params: Promise<{ parts?: string[] }> }) {\n  return <p>{String(Boolean(params))}</p>;\n}\n`,
    "app/api/hello/route.ts": `export function GET() {\n  return new Response("hello");\n}\n`,
  });
  const routes = Object.keys(changes).filter((path) => path.startsWith("src/routes/"));
  assert.ok(routes.includes("src/routes/_members/teams/$team/settings/profile/index.tsx") && routes.includes("src/routes/blog/$slug/index.tsx"), routes.join(" "));
  assert.deepEqual(await problemsIn(changes, /^src\/routes\//), []);
  // The import is still there where the file renders it.
  const used = routes.filter((path) => /<NotFound\b/.test(changes[path] ?? ""));
  assert.ok(used.length > 0, "a streamed server route renders the not-found boundary of the route above");
  for (const path of routes) {
    const text = changes[path] ?? "";
    assert.equal(/^import NotFound from /m.test(text), /\bNotFound\b/.test(text.replace(/^import NotFound from .*$/m, "")), path);
    assert.equal(/\bnextParams\b.*from /.test(text), /\bnextParams\(/.test(text), path);
  }
});

test("the stand-ins, vite.config, the router and the server entry are lint-clean as an app gets them", async () => {
  const changes = await migrate({
    "next.config.mjs": `import createMDX from "@next/mdx";\nconst withMDX = createMDX({});\nexport default withMDX({ pageExtensions: ["tsx", "mdx"] });\n`,
    "package.json": JSON.stringify({ name: "app", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", "@next/mdx": "16.2.0" } }, null, 2),
    "proxy.ts": `export function proxy() {\n  return undefined;\n}\n`,
    "app/api/hello/route.ts": `export function GET() {\n  return new Response("hello");\n}\n`,
  });
  assert.ok(changes["vite.config.ts"]?.includes("mdx("), "the fixture has an @next/mdx plugin to carry");
  assert.deepEqual(await problemsIn(changes), []);
});

test("the gate fails on an unused import, an unused binding and an unformatted report", async () => {
  const dir = mkdtempSync(join(tmpdir(), "next-start-generated-test-"));
  try {
    mkdirSync(join(dir, "src/routes"), { recursive: true });
    writeFileSync(join(dir, "src/routes/index.tsx"), `import { createFileRoute } from "@tanstack/react-router";\nimport NotFound from "../../app/not-found";\nexport const Route = createFileRoute("/")({ component: () => { const data = 1; return null; } });\n`);
    writeFileSync(join(dir, "src/routes/REPORT.md"), "# Report\n\n- Where: __tests__/a.test.ts\n");
    writeFileSync(join(dir, "src/routes/migration.json"), JSON.stringify({ changed: ["a", "b"] }, null, 2) + "\n");
    const { rules } = (await checkGenerated(dir)) as { rules: Record<string, number> };
    assert.deepEqual(rules, { "@typescript-eslint/no-unused-vars": 2, "prettier --check (Markdown)": 1, "prettier --check (JSON)": 1 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("generated JSON is laid out as Prettier's defaults lay it out", async () => {
  // A seeded generator: the same values on every run.
  let seed = 0x2f6e2b1;
  const random = (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % below;
  };
  const words = ["a", "src/routes/index.tsx", "app/[slug]/page.tsx", "with \"quotes\" and \\ slash", "日本語のパス/ファイル.ts", "é", "x".repeat(30), "", "line\nbreak"];
  const value = (depth: number): unknown => {
    const kind = random(depth > 3 ? 5 : 8);
    if (kind === 0) return random(100000) - 500;
    if (kind === 1) return words[random(words.length)];
    if (kind === 2) return [true, false, null][random(3)];
    if (kind === 3) return random(1000) / 7;
    if (kind === 4) return random(2) ? [] : {};
    if (kind === 5) return Array.from({ length: random(14) }, () => random(4) ? random(10 ** random(9)) : value(depth + 1));
    if (kind === 6) return Array.from({ length: random(7) }, () => value(depth + 1));
    return Object.fromEntries(Array.from({ length: random(6) }, (_, i) => [`${words[random(3)]}${i}`, value(depth + 1)]));
  };
  for (let i = 0; i < 400; i++) {
    const sample = i % 2 ? { created: value(0), nested: [value(1), value(1)] } : value(0);
    const text = jsonFileText(sample);
    assert.deepEqual(JSON.parse(text), JSON.parse(JSON.stringify(sample)));
    assert.equal(await prettier.format(text, { parser: "json" }), text, `sample ${i}`);
  }
  // The marker's shape: a short list on one line, a long one open.
  assert.equal(jsonFileText({ changed: ["app/layout.tsx", "package.json"], created: [] }), `{\n  "changed": ["app/layout.tsx", "package.json"],\n  "created": []\n}\n`);
});

test("REPORT.md keeps a path that Markdown would read as emphasis", async () => {
  const report: MigrationReport = {
    schemaVersion: "2.0", workflow: "next-16-to-tanstack-start-1", status: "migrated", source: { marker: "src/start/migration.json" },
    issues: [{
      id: "private-import", bucket: "needs-review", severity: "changes-behavior", locations: [{ file: "__tests__/unit/open.test.ts" }],
      done: "Kept *as written* in __tests__/unit/open.test.ts and app/[slug]/snake_case.tsx  with two spaces.",
      options: [{ kind: "app", what: "Replace the import.", where: "__tests__/unit/open.test.ts, _private/__init__.ts", tradeoffs: ["a * b"] }],
      verify: "Run __tests__.", rerun: { behavior: "Reads the marker." },
    }],
    checks: [{ id: "build-and-http", status: "unavailable", reason: "No paired build of __tests__." }],
  } as never;
  const text = renderReport(report);
  assert.match(text, /Where: \\_\\_tests\\_\\_\/unit\/open\.test\.ts, \\_private\/\\_\\_init\\_\\_\.ts/);
  assert.match(text, /snake_case\.tsx with two spaces/);
  assert.equal(await prettier.format(text, { filepath: "REPORT.md" }), text);
});

test("every test runs the workflow through the harness, so the gate sees its output", () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".test.ts"))) {
    const text = readFileSync(join(dir, name), "utf8");
    assert.doesNotMatch(text, /import\s*\{[^}]*\brunWorkflow\b[^}]*\}\s*from\s*"codemod\/testing"|\{\s*runWorkflow\s*\}\s*=\s*await import\("codemod\/testing"\)/, `${name}: import runWorkflow from ./harness.ts`);
  }
});

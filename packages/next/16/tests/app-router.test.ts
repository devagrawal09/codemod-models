import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("route module facts follow explicit aliases and unambiguous star re-exports", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getRouteModules(n.getAppRouterApp());
  }, app({
    "app/page.tsx": `export { Home as default } from "./home.tsx";
export { meta as metadata, view as viewport } from "./home.tsx";
export { generateStaticParams } from "./static";
export const dynamic = "force-static", revalidate = 30, maxDuration = 2 * 30;
export function ignored() { const runtime = "edge"; }`,
    "app/home.tsx": `import { redirect } from "next/navigation";
export async function Home({ params, searchParams: query }) { return <div />; }
export const meta = { title: "Home" };
export const view = { width: "device-width" };`,
    "app/static.ts": `export function generateStaticParams() { return []; }`,
    "app/api/items/[id]/route.ts": `const $get = (req: Request, context: object) => Response.json({});
export { $get as GET };
export { send as POST, DELETE, OPTIONS } from "./methods";
export * from "./barrel";
export const runtime = "edge", fetchCache = "force-no-store";`,
    "app/api/items/[id]/methods.ts": `export default function notForwarded() {}
export function send(req: Request) { return Response.json({}); }
export const DELETE = () => new Response(null);
export const OPTIONS = ((request: Request) => new Response(null)) satisfies Function;
export type PUT = never;`,
    "app/api/items/[id]/barrel.ts": `export * from "./other";`,
    "app/api/items/[id]/other.ts": `export const PUT = req => new Response(null);
export function PATCH(req: Request, ctx: object) { return new Response(null); }
export function HEAD() { return new Response(null); }`,
    "app/(docs)/layout.tsx": `const Layout = ({ children }) => children;
export { Layout as default };
export { titles as generateMetadata, viewport as generateViewport } from "./meta";`,
    "app/(docs)/meta.ts": `export function titles() { return {}; }
export const viewport = () => ({});`,
  }));
  const page = got["app/page.tsx"]!;
  assert.equal(page.hasDefault, true);
  assert.equal(page.guards, true);
  assert.equal(page.component.async, true);
  assert.deepEqual(page.component.props, ["params", "searchParams"]);
  assert.equal(page.metadata, "value");
  assert.equal(page.viewport, "value");
  assert.equal(page.generateStaticParams, true);
  assert.deepEqual(page.segmentConfig, {
    dynamic: { kind: "literal", value: "force-static" },
    revalidate: { kind: "literal", value: 30 },
    maxDuration: { kind: "unknown" },
  });
  assert.deepEqual(page.unknownExports, []);
  const api = got["app/api/items/[id]/route.ts"]!;
  assert.equal(api.hasDefault, false);
  assert.deepEqual(Object.fromEntries(api.handlers.map(h => [h.method, h.arity])),
    { GET: 2, POST: 1, DELETE: 0, OPTIONS: 1, PUT: 1, PATCH: 2, HEAD: 0 });
  assert.deepEqual(api.segmentConfig, {
    runtime: { kind: "literal", value: "edge" },
    fetchCache: { kind: "literal", value: "force-no-store" },
  });
  const layout = got["app/(docs)/layout.tsx"]!;
  assert.equal(layout.metadata, "function");
  assert.equal(layout.viewport, "function");
  assert.deepEqual(layout.component.props, ["children"]);
});

test("unresolved, cyclic and ambiguous exports never invent route handlers", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getRouteModules(n.getAppRouterApp());
  }, app({
    "app/page.tsx": `export { default } from "./loop";`,
    "app/loop.tsx": `export { default } from "./page";`,
    "app/api/route.ts": `export * from "./a";\nexport * from "./b";\nexport * from "uninstalled";`,
    "app/api/a.ts": "export const GET = () => {};\nexport * from './b';",
    "app/api/b.ts": "export const GET = () => {};",
  }));
  assert.equal(got["app/page.tsx"]!.component.kind, "reexport");
  assert.ok(got["app/page.tsx"]!.unknownExports.some(flag => flag.file.endsWith("loop.tsx")));
  assert.deepEqual(got["app/api/route.ts"]!.handlers, []);
  assert.deepEqual(got["app/api/route.ts"]!.unknownExports.map(f => f.line), [2, 3]);
});

test("a configured MDX page is a route but its compiled exports are unknown", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getRouteModules(n.getAppRouterApp());
  }, app({
    "next.config.mjs": `export default { pageExtensions: ["js", "ts", "tsx", "mdx"] };`,
    "app/page.mdx": "# Home\n",
  }));
  assert.match(got["app/page.mdx"]!.unknownExports[0]!.why, /compiler output is unknown/);
});

test("inventory reads src apps, adjacent libraries, document JSX, slots and metadata modules", async () => {
  const got = await inStep(() => {
    const n = next();
    const a = n.getAppRouterApp();
    return {
      apps: n.getAppRouterApps(),
      sources: n.getSourceFiles(a),
      documents: n.getDocumentLayouts(a),
      slots: n.getParallelSlots(a),
      metadata: n.getMetadataFiles(a),
      images: n.getImageFiles(a),
      esm: n.usesEsModules(a),
    };
  }, app({
    "package.json": JSON.stringify({ name: "example", type: "module", dependencies: { next: "^16.0.0" } }),
    "src/app/layout.tsx": `export default function Layout() { return <html lang="en"><body /></html>; }`,
    "src/app/a/layout.tsx": `// <html lang="en">\nexport default function Nested() { return "<html >"; }`,
    "src/app/a/@modal/default.jsx": `export default function Modal() { return null; }`,
    "src/app/robots.js": `export default function robots() { return { rules: [] }; }`,
    "src/app/sitemap.ts": `const perId = () => [{ id: "one" }]; export { perId as generateSitemaps };\nexport default () => Promise.resolve([]);`,
    "src/app/opengraph-image.tsx": `export const generateImageMetadata = () => [{ id: "home" }];`,
    "src/app/_private/icon.tsx": "",
    "lib/shared.mts": "",
    "tools/tool.cjs": "",
    ".next/app/fake/page.tsx": "",
    "dist/app/fake/page.tsx": "",
    "public/static.js": "",
    "scripts/tool.ts": "",
    "e2e/smoke.ts": "",
    "src/.output/app/fake/page.tsx": "",
  }));
  assert.deepEqual(got.apps, ["."]);
  assert.equal(got.esm, true);
  assert.ok(got.sources.includes("lib/shared.mts"));
  assert.ok(got.sources.includes("tools/tool.cjs"));
  assert.ok(!got.sources.includes("public/static.js"));
  assert.ok(got.sources.includes("scripts/tool.ts"));
  assert.ok(got.sources.includes("e2e/smoke.ts"));
  assert.ok(got.sources.every(f => !f.includes("/fake/")));
  assert.deepEqual(got.documents, ["src/app/layout.tsx"]);
  assert.deepEqual(got.slots["src/app/a/layout.tsx"], ["modal"]);
  assert.deepEqual(got.metadata.map(m => [m.path, m.perId, m.async]),
    [["/robots.txt", false, false], ["/sitemap.xml", true, true]]);
  assert.deepEqual(got.images.map(m => [m.file, m.key, m.perId]),
    [["src/app/opengraph-image.tsx", "openGraph", true]]);
});

test("source and font inventory reaches declared workspace packages; opaque font options are flagged", async () => {
  const got = await inStep(() => {
    const n = next();
    const a = n.getAppRouterApp("apps/web");
    return {
      apps: n.getAppRouterApps(),
      fonts: n.getFonts(a, n.getSourceFiles(a)),
      tailwind: n.getPostcssTailwind(a),
      nextPeers: n.getPackagesImportingNext(a, ["next", "nuqs", "dev-addon", "@demo/ui"]),
      externals: n.getServerExternalPackages(),
    };
  }, {
    "package.json": JSON.stringify({ name: "root", private: true }),
    "pnpm-workspace.yaml": `packages:\n  - apps/*\n  - packages/*\ncatalog:\n  next: ^16.2.0\n  '@tailwindcss/postcss': ^4.1.0\ncatalogs:\n  old:\n    next: ^15.0.0\n`,
    "apps/web/package.json": JSON.stringify({
      name: "web",
      dependencies: { next: "catalog:", "@demo/ui": "workspace:*", nuqs: "^2.0.0" },
      devDependencies: { "@tailwindcss/postcss": "catalog:", "dev-addon": "^1.0.0" },
    }),
    "apps/old/package.json": JSON.stringify({ name: "old", dependencies: { next: "catalog:old" } }),
    "apps/old/app/page.tsx": "",
    "apps/web/postcss.config.mjs": `export default { plugins: { "@tailwindcss/postcss": {} } };`,
    "apps/web/app/page.tsx": `import { Inter as Font, Roboto_Mono } from "next/font/google";
const opt = { subsets: ["latin"] };
const unknown = Font(opt);
const mono = Roboto_Mono({ display: "block", variable: "--mono" });
export default function Page() { return mono.className; }`,
    "packages/ui/package.json": JSON.stringify({ name: "@demo/ui", peerDependencies: { next: "*" } }),
    "packages/ui/fonts.ts": `import local from "next/font/local";
export const brand = local({ src: [{ path: "./regular.woff2" }, { path: "./bold.woff2", weight: "700" }],
  weight: "400", style: "normal", display: "fallback", variable: "--brand" });`,
    "packages/ui/regular.woff2": "placeholder",
    "packages/ui/bold.woff2": "placeholder",
    "packages/ui/dist/fonts.js": `import { Inter } from "next/font/google"; const ignored = Inter({ variable: "--build" });`,
  });
  assert.deepEqual(got.apps, ["apps/web"]);
  assert.equal(got.tailwind, "^4.1.0");
  assert.deepEqual(got.nextPeers, ["nuqs", "dev-addon"]);
  assert.ok(got.externals.includes("@next/safe-image-optimization"));
  assert.deepEqual(got.fonts.googleExports, ["Inter", "Roboto_Mono"]);
  assert.deepEqual(got.fonts.calls.map(f => [f.file, f.options.variable, f.options.display]), [
    ["apps/web/app/page.tsx", "--mono", "block"],
    ["packages/ui/fonts.ts", "--brand", "fallback"],
  ], JSON.stringify(got.fonts));
  assert.deepEqual(got.fonts.calls[1]!.sources, [
    { path: "./regular.woff2", weight: "400", style: "normal" },
    { path: "./bold.woff2", weight: "700", style: "normal" },
  ]);
  assert.deepEqual(got.fonts.flagged.map(flag => flag.line), [3]);
});

test("asset inventory proves Node imports and path origins, and flags uncertain reads", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getTracedAssetReads(n.getAppRouterApp());
  }, app({
    "app/page.tsx": "",
    "assets/cwd.woff2": "",
    "app/module.otf": "",
    "app/icons.svg": "",
    "app/assets.ts": `import { readFile as load } from "node:fs/promises";
import { readFileSync } from "node:fs";
import * as link from "node:path";
import { fileURLToPath as toPath } from "node:url";
const here = link.dirname(toPath(import.meta.url));
export const one = load(link.join(process.cwd(), "assets/cwd.woff2"));
export const two = readFileSync(link.join(here, "module.otf"));
export const three = fetch(new URL("./icons.svg", import.meta.url));
export const callback = (readFileSync: Function) => readFileSync(link.join(here, "module.otf"));`,
    "app/module.ts": `import { promises as fs } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
export const font = fs.readFile(join(here, "module.otf"));`,
    "app/opaque.ts": `import { readFile } from "custom-fs";
import { join } from "node:path";
export const opaque = readFile(join(process.cwd(), "assets/cwd.woff2"));`,
  }));
  // A module with a shadowed readFileSync binding is conservatively not rewritten.
  assert.deepEqual(got.inlined.map(r => [r.file, r.sync, r.response ?? false]), [
    ["assets/cwd.woff2", false, false], ["app/icons.svg", false, true], ["app/module.otf", false, false],
  ]);
  assert.deepEqual(got.flagged.map(f => [f.file, f.line]), [["app/assets.ts", 7], ["app/assets.ts", 9], ["app/opaque.ts", 3]]);
});

test("runtime asset inventory groups helper reads and distinguishes traceable content from manual deployment work", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getTracedAssetReads(n.getAppRouterApp());
  }, app({
    "app/page.tsx": `import { readContent } from "./reader";
export default async function Page() { return await readContent("hello", "en"); }`,
    "content/hello/en.mdx": "example",
    "content/hello/other.json": "{}",
    "app/near.txt": "example",
    "app/reader.ts": `import { readFile as load, readdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { createRequire } from "node:module";
import { createTwoslasher } from "twoslash";
export function readContent(slug: string, locale: string) {
  const input = join(process.cwd(), "content", slug, \`\${locale}.mdx\`);
  return load(input, "utf8");
}
export function readAgain(slug: string, locale: string) {
  return load(join(process.cwd(), "content", slug, \`\${locale}.mdx\`));
}
export const file = readFileSync(new URL("./near.txt", import.meta.url));
export const list = readdir(join(process.cwd(), "data"));
const req = createRequire(import.meta.url);
export const packageAsset = req.resolve("some-package/data.bin");
export function loadPage(locale: string, filename: string) {
  const pages = join(process.cwd(), "pages");
  return load(normalize(\`\${pages}/\${locale}/\${filename}\`), "utf8");
}
export const loadLocale = (locale: string) => import(\`@test/i18n/locales/\${locale}.json\`);`,
    "app/browser.tsx": `"use client"; import { readFileSync } from "fs"; export const data = readFileSync("skip.json");`,
  }));
  assert.deepEqual(got.runtimeAssets.map(({ files }) => files), [
    ["content/hello/en.mdx"], ["content/hello/en.mdx"], ["app/near.txt"],
  ]);
  const content = got.runtimeFlags.filter((flag) => flag.why.startsWith("runtime file read: content/"));
  assert.equal(content.length, 1);
  assert.match(content[0]!.why, /app\/page\.tsx.*build copies/);
  assert.ok(got.runtimeFlags.some((flag) => /ship data in the server's working directory/.test(flag.why)));
  assert.ok(got.runtimeFlags.some((flag) => /require.resolve.*server output/.test(flag.why)));
  assert.ok(got.runtimeFlags.some((flag) => flag.why.startsWith("runtime file read: pages/")));
  assert.ok(got.runtimeFlags.some((flag) => flag.why.startsWith("runtime package files: dynamic import under @test/i18n/locales/")));
  assert.ok(!got.runtimeFlags.some((flag) => flag.file === "app/browser.tsx"));
  assert.deepEqual(got.runtimePackages, ["typescript"]);
});

test("pages API config forwarded or computed elsewhere is unknown rather than absent", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getPagesApiRoutes(n.getAppRouterApp());
  }, app({
    "app/page.tsx": "",
    "pages/api/star.ts": `export { default } from "../../shared";\nexport * from "../../shared";`,
    "pages/api/named.ts": `export { default, options as config } from "../../shared";`,
    "pages/api/computed.ts": `const key = "api";\nexport const config = { [key]: { bodyParser: false } };\nexport default function handler() {}`,
  }));
  assert.deepEqual(got.map(r => [r.path, r.handler, r.config]), [
    ["/api/computed", "function", { kind: "dynamic", line: 2 }],
    ["/api/named", "callable", { kind: "dynamic", line: 1 }],
    ["/api/star", "callable", { kind: "dynamic", line: 2 }],
  ]);
});

test("runtime content skips gitignored files and names the selected JSON", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getTracedAssetReads(n.getAppRouterApp());
  }, app({
    ".gitignore": "data/generated/\ndata/*.json\n!data/public.json\n",
    "data/private/.gitignore": "/ignored.json\n",
    "data/generated/secret.json": "{}",
    "data/private/credentials.json": "{}",
    "data/private/settings.json": "{}",
    "data/private/ignored.json": "{}",
    "data/ignore.json": "{}",
    "data/public.json": "{}",
    "app/page.tsx": `import { readFile } from "node:fs/promises";
import { join } from "node:path";
export default async function Page() { return readData("public"); }
function readData(name: string) { return readFile(join(process.cwd(), "data", \`\${name}.json\`), "utf8"); }`,
  }));
  assert.deepEqual(got.runtimeAssets[0]?.files, ["data/private/settings.json", "data/public.json"]);
  assert.match(got.runtimeFlags[0]?.why ?? "", /2 currently matched files.*data\/private\/settings\.json, data\/public\.json/);
});

test("runtime file diagnostics never suggest shipping the app root, hidden files or create probes", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getTracedAssetReads(n.getAppRouterApp());
  }, app({
    "app/page.tsx": `import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
export default function Page(name: string) {
  existsSync(join(process.cwd(), ".env.local"));
  const cache = join(process.cwd(), ".cache/app");
  if (!existsSync(cache)) mkdirSync(cache, { recursive: true });
  const output = join(process.cwd(), "generated.txt");
  if (!statSync(output, { throwIfNoEntry: false })) writeFileSync(output, "");
  readdirSync(process.cwd());
  readFileSync(\`./\${name}.json\`);
  readFileSync(".env.runtime");
}`,
  }));
  assert.equal(got.runtimeAssets.length, 0);
  assert.equal(got.runtimeFlags.filter(flag => flag.why.includes("reads from the app root")).length, 2);
  assert.equal(got.runtimeFlags.filter(flag => flag.why.includes("hidden path was not copied")).length, 1);
  assert.ok(!got.runtimeFlags.some(flag => /ship \.|generated.txt/.test(flag.why)));
});

test("filesystem reads trace literal route-group/bracket paths without matching look-alikes", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getTracedAssetReads(n.getAppRouterApp());
  }, app({
    "content/docs/(group)/[language]/index.mdx": "# Hello",
    "content/docs/(group)/[language]/.env": "fixture-secret",
    "content/docs/(group)/l/wrong.mdx": "# Wrong",
    "content/docs/(group)/[language]/unsafe.sh": "exit 77",
    "app/page.tsx": `import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
const dir = path.resolve("content/docs/(group)/[language]");
export default function Page() { return [readdirSync(dir), readFileSync("content/docs/(group)/[language]/index.mdx", "utf8")]; }`,
  }));
  assert.deepEqual(got.runtimeAssets.map(({ directory, file, files }) => [directory ?? file, files]), [
    ["content/docs/(group)/[language]", ["content/docs/(group)/[language]/index.mdx"]],
    ["content/docs/(group)/[language]/index.mdx", ["content/docs/(group)/[language]/index.mdx"]],
  ]);
});

test("local schema data comes only from bound explicit server loader inputs", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.getTracedAssetReads(n.getAppRouterApp());
  }, app({
    "app/page.tsx": "export default function Page() { return null; }",
    "app/reader.ts": `import { createOpenAPI as open } from "fumadocs-openapi/server";
import { createAsyncAPI as asyncApi } from "@fumadocs/asyncapi/server";
import { createGraphQL as graph } from "@fumadocs/graphql/server";
import { createOpenAPI as fake } from "other";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
export const a = open({ input: { main: resolve("docs/open.yaml") }, includeDocument: false });
export const b = asyncApi({ input: { main: resolve("docs/async.json") } });
export const c = graph({ input: { main: resolve("docs/schema.graphql") }, examples: [resolve("docs/example.graphql")] });
export const d = fake({ input: { main: resolve("docs/unrelated.yaml") } });
export const e = open({ input: { private: resolve("docs/service-account.yml"), external: "https://example.invalid/openapi.yaml",
  unsafe: resolve("../outside.yml"), repeated: resolve("docs/reused.yaml") } });
export const repeated = resolve("docs/reused.yaml");
export const f = open({ ...unknownOptions, input: { main: resolve("docs/opaque.yaml") } });
export const g = readFile("docs/typeface.ttf");`,
    "docs/open.yaml": "{}", "docs/async.json": "{}", "docs/schema.graphql": "type Query { ok: Boolean }",
    "docs/example.graphql": "query { ok }", "docs/typeface.ttf": "fixture",
    "docs/unrelated.yaml": "{}", "docs/service-account.yml": "dummy", "docs/reused.yaml": "{}", "docs/opaque.yaml": "{}",
  }));
  assert.deepEqual(got.runtimeAssets.map(read => read.file), ["docs/open.yaml", "docs/async.json", "docs/schema.graphql", "docs/example.graphql"]);
  assert.deepEqual(got.inlined.map(read => read.file), ["docs/typeface.ttf"]);
});

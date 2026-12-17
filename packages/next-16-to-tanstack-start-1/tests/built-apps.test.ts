// Migrated apps built and served for real, on tests/tools/built-fixture.mjs: the published CLI
// migrates, Vite builds, and the probes ask the production server. Opt in, since each app installs
// Next.js and then TanStack Start:
//   NEXT_TO_START_HTTP=1 node --test tests/built-apps.test.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { STAND_IN_FILES } from "../stand-ins.generated.ts";

// @ts-expect-error: a plain .mjs module without types
import { buildMigrated, buildNext, migrateFixture, request, run, withBuiltServer } from "./tools/built-fixture.mjs";

type Response = { status: number; headers: Record<string, string>; body: string };
const skip = process.env.NEXT_TO_START_HTTP ? false : "builds real servers: set NEXT_TO_START_HTTP=1";
const options = { skip, timeout: 900_000 };

/** A Next.js app from `files`, installed, migrated and built; removed after `check`. */
function viteBuild(dir: string, env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], {
    cwd: dir, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env },
  });
  const log = (result.stdout ?? "") + (result.stderr ?? "");
  process.stderr.write(log);
  if (result.error) throw result.error;
  return { status: result.status, log };
}

async function builtApp(files: Record<string, string>, check: (dir: string, log: string) => Promise<void>, beforeBuild?: (dir: string) => void, subdir?: string) {
  const root = mkdtempSync(join(tmpdir(), "next-to-start-built-"));
  const dir = subdir ? join(root, subdir) : root;
  let log = "";
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    if (beforeBuild) {
      migrateFixture(dir);
      beforeBuild(dir);
      run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
      const result = viteBuild(dir);
      assert.equal(result.status, 0, result.log);
      log = result.log;
    } else buildMigrated(dir);
    await check(dir, log);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const manifest = (name: string) =>
  JSON.stringify({ name, private: true, type: "module", scripts: { build: "next build", start: "next start" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } });
const documentLayout = `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
const text = (name: string, body = name) => `export default function ${name}() {\n  return <p>${body}</p>;\n}\n`;

test("dev SSR keeps extensionless ESM in Vite and loads circular CommonJS on Node; the installed Flight wire is recognized", options, async () => {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-dev-deps-"));
  const write = (path: string, contents: string) => {
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents);
  };
  try {
    const names = ["fixture-dual-tree", "fixture-node-collector"];
    write("deps/tree/package.json", JSON.stringify({
      name: names[0], version: "1.0.0", main: "lib/cjs/index.js",
      exports: { import: "./lib/esm/index.js", require: "./lib/cjs/index.js" },
    }));
    write("deps/tree/lib/esm/index.js", 'export { tree } from "./types/core";');
    write("deps/tree/lib/esm/types/core.js", 'export const tree = "Vite ESM tree";');
    write("deps/tree/lib/cjs/index.js", 'exports.tree = "CJS tree (wrong import)";');
    write("deps/collector/package.json", JSON.stringify({
      name: names[1], version: "1.0.0", main: "build/src/index.js", module: "build/esm/index.js",
      exports: {
        ".": { module: "./build/esm/index.js", default: "./build/src/index.js" },
        "./node-http": { module: "./build/esm/index.js", default: "./build/src/index.js" },
      },
    }));
    write("deps/collector/build/src/index.js", 'exports.make = () => "Node CommonJS collector"; exports.observed = require("./cycle.js").observed;');
    write("deps/collector/build/src/cycle.js", 'const read = () => require("./index.js").make(); exports.observed = read();');
    write("deps/collector/build/esm/index.js", 'export const observed = "ESM collector (wrong import)";');
    // Pack them so npm installs ordinary packages, not workspace symlinks.
    run(dir, "npm", ["pack", "./deps/tree", "./deps/collector"]);
    const pkg = JSON.parse(manifest("dev-deps"));
    for (const name of names) pkg.dependencies[name] = `file:./${name}-1.0.0.tgz`;
    write("package.json", JSON.stringify(pkg));
    write("app/layout.tsx", documentLayout);
    write("app/page.tsx", text("Ready"));
    write("app/studio/page.tsx", `import Studio from "./studio"; export default function Page() { return <Studio />; }`);
    write("app/studio/studio.tsx", `"use client";
import { tree } from "fixture-dual-tree";
import { observed } from "fixture-node-collector/node-http";
export default function Studio() { return <><h1>{tree}</h1><p>{observed}</p></>; }`);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    migrateFixture(dir);
    await withBuiltServer(dir, { framework: "dev" }, async (origin: string) => {
      const result: Response = await request(origin, "/studio");
      assert.equal(result.status, 200);
      assert.match(result.body, /<h1>Vite ESM tree<\/h1>/, "the dual package's ESM was rendered on the server");
      assert.match(result.body, /<p>Node CommonJS collector<\/p>/, "the CJS require cycle was resolved on the server");
    });
    checkInstalledFlight(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Use plugin-rsc's actual vendored renderer (the same entry its RSC plugin
// imports), not a separately installed react-server-dom-webpack.
function checkInstalledFlight(dir: string) {
  for (const mode of ["production", "development"]) {
    run(dir, process.execPath, ["--conditions=react-server", "--input-type=module", "-e", `
      import assert from "node:assert/strict";
      process.env.NODE_ENV = ${JSON.stringify(mode)};
      const { renderToReadableStream } = await import("@vitejs/plugin-rsc/vendor/react-server-dom/server.edge");
      const { checkFlightRows } = await import("./src/start/flight-rows.ts");
      console.warn = () => assert.fail("the Flight scanner fell back on the installed renderer's wire format");
      const payload = '長'.repeat(1200) + '\\n2:E{"digest":"fake"}\\n';
      const bytes = new TextEncoder().encode(payload);
      const model = { payload, bytes, values: [true, null, -1] };
      const render = (value) => renderToReadableStream(value, {}, { onError: () => "nested;重定向" });
      const healthy = render(model);
      const [wire, scan] = healthy.tee();
      const captured = await new Response(wire).text();
      assert.match(captured, /[a-f0-9]+:T[a-f0-9]+,/);
      assert.match(captured, /[a-f0-9]+:o[a-f0-9]+,/);
      await checkFlightRows(scan);
      const child = Promise.resolve().then(() => { throw new Error("fixture failure"); });
      await assert.rejects(checkFlightRows(render({ ...model, child })), { digest: "nested;重定向" });
    `]);
  }
}

// Many shapes in one app (src/app, groups, catch-alls, route handlers, pages API, proxy, metadata routes, redirects
// and headers in next.config), each answered as next start answers it.
const credentials = [
  ".npmrc", ".netrc", ".pypirc", ".ssh/data.txt", ".aws/data.txt", "cert.pem", "id_ed25519",
  "tls.key", "tls.p12", "tls.pfx", ".htpasswd", ".dockercfg", ".docker/config.json",
  "credentials-local.json", "service-account-dev.json",
];
const unsafeTrace = [...credentials, ".secret", ".nested/data.txt"];
const exactTrace = ["./traced/.allowed", ...credentials.map(path => "./traced/" + path)];

const COMBO: Record<string, string> = {
  "package.json": (() => {
    const pkg = JSON.parse(manifest("combo"));
    pkg.dependencies.ms = "2.1.3";
    pkg.dependencies.twoslash = "0.3.9";
    pkg.devDependencies["@types/ms"] = "2.1.0";
    return JSON.stringify(pkg);
  })(),
  "tsconfig.json": JSON.stringify({ compilerOptions: { target: "ES2017", lib: ["dom", "dom.iterable", "esnext"], strict: true, noEmit: true, module: "esnext", moduleResolution: "bundler", jsx: "preserve", paths: { "@/*": ["./src/*"] }, plugins: [{ name: "next" }] }, include: ["next-env.d.ts", "**/*.ts", "**/*.tsx"], exclude: ["node_modules"] }),
  "next.config.ts": `import type { NextConfig } from "next";\nconst nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/api/runtime-tree": ["./traced/**/*", "./.env.fake", "./node_modules/**", "./traced/outbound.txt", "../outside.txt", "/etc/hosts", ...${JSON.stringify(exactTrace)}], "/unmatched": ["./unselected/**/*"] },
  outputFileTracingExcludes: { "/api/runtime-*": ["./traced/omit.txt"] },
  async redirects() {
    return [{ source: "/old", destination: "/about", permanent: false }];
  },
  async headers() {
    return [{ source: "/api/:path*", headers: [{ key: "x-api", value: "1" }] }];
  },
};
export default nextConfig;
`,
  "src/app/layout.tsx": `import type { Metadata } from "next";\nexport const metadata: Metadata = { title: { default: "Combo", template: "%s | Combo" } };\n${documentLayout}`,
  "src/app/page.tsx": `import Link from "next/link";\nexport default function Home() {\n  return (\n    <main>\n      <h1>Home</h1>\n      <Link href="/about">About</Link>\n    </main>\n  );\n}\n`,
  "src/app/not-found.tsx": text("NotFound", "Root not found"),
  "src/app/about/page.tsx": `import type { Metadata } from "next";\nexport const metadata: Metadata = { title: "About" };\nexport default function About() {\n  return <p>About page</p>;\n}\n`,
  "src/app/blog/[slug]/page.tsx": `import type { Metadata } from "next";\nexport async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {\n  return { title: "Post " + (await params).slug };\n}\nexport default async function Post({ params }: { params: Promise<{ slug: string }> }) {\n  return <article>Post {(await params).slug}</article>;\n}\n`,
  "src/app/[team]/(dashboard)/layout.tsx": `export default function Dash({ children }: { children: React.ReactNode }) {\n  return <section data-layout="dash">{children}</section>;\n}\n`,
  "src/app/[team]/(dashboard)/settings/page.tsx": `export default async function Settings({ params }: { params: Promise<{ team: string }> }) {\n  return <p>Settings for {(await params).team}</p>;\n}\n`,
  "src/app/docs/[[...slug]]/page.tsx": `export default async function Docs({ params }: { params: Promise<{ slug?: string[] }> }) {\n  const { slug } = await params;\n  return <p>Docs {(slug ?? ["index"]).join("/")}</p>;\n}\n`,
  "src/app/shop/[...path]/page.tsx": `export default async function Shop({ params }: { params: Promise<{ path: string[] }> }) {\n  return <p>Shop {(await params).path.join("/")}</p>;\n}\n`,
  "src/app/files/[...rest]/route.ts": `export async function GET(_request: Request, { params }: { params: Promise<{ rest: string[] }> }) {\n  return new Response("files " + (await params).rest.join("/"));\n}\n`,
  "src/app/api/items/[id]/route.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport const dynamic = "force-dynamic";\nexport async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {\n  return NextResponse.json({ id: (await params).id, q: request.nextUrl.searchParams.get("q") });\n}\n`,
  "src/app/robots.ts": `import type { MetadataRoute } from "next";\nexport default function robots(): MetadataRoute.Robots {\n  return { rules: { userAgent: "*", allow: "/" } };\n}\n`,
  "src/proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport function proxy(request: NextRequest) {\n  const response = NextResponse.next();\n  response.headers.set("x-proxy", request.nextUrl.pathname);\n  return response;\n}\nexport const config = { matcher: ["/((?!_next/static|favicon.ico).*)"] };\n`,
  "src/app/api/ms/route.ts": `import ms from "ms";\nexport function GET() {\n  return Response.json({ ms: ms("2h") });\n}\n`,
  "src/pages/api/legacy.ts": `import type { NextApiRequest, NextApiResponse } from "next";\nexport default function handler(req: NextApiRequest, res: NextApiResponse) {\n  res.status(200).json({ method: req.method, q: req.query.q ?? null });\n}\n`,
  "content/examples/delete-me.mdx": "must not ship",
  "src/app/api/runtime-cwd/content.ts": `import { readFile } from "node:fs/promises";
import { join } from "node:path";
export function readContent(group: string, locale: string) {
  const file = join(process.cwd(), "content", group, \`\${locale}.mdx\`);
  return readFile(file, "utf8");
}`,
  "src/app/api/runtime-cwd/route.ts": `import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readContent } from "./content";
export async function GET() { return new Response(await readContent("examples", "en")); }
export async function POST() {
  const tree = join(process.cwd(), "content", "examples");
  await mkdir(tree, { recursive: true });
  await writeFile(join(tree, "fresh.mdx"), "just written");
  return new Response(await readContent("examples", "fresh"));
}`,
  "src/app/api/runtime-module/data.txt": "module content shipped",
  "src/app/api/runtime-module/route.ts": `import { readFileSync } from "node:fs";
export function GET() { return new Response(readFileSync(new URL("./data.txt", import.meta.url), "utf8")); }`,
  "content/examples/fr.mdx": "packaged French",
  "content/examples/nested/extra.mdx": "packaged nested",
  "src/app/api/runtime-listing/route.ts": `import { existsSync, glob as globCallback, globSync, opendirSync, readdir as readdirCallback, readFileSync } from "node:fs";
import { access, glob, opendir, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
export async function GET() {
  const root = join(process.cwd(), "content/examples");
  const fr = join(root, "fr.mdx");
  const relativeName = entry => entry.isFile() ? entry.name : entry.name + "/";
  const dir = await opendir(root, { recursive: true });
  const streamed = [];
  for await (const entry of dir) streamed.push(relativeName(entry));
  const sync = opendirSync(root);
  const first = sync.readSync()?.name;
  sync.closeSync();
  const viaCallback = await new Promise((resolve, reject) =>
    readdirCallback(root, (error, entries) => error ? reject(error) : resolve(entries)));
  const viaGlobCallback = await new Promise((resolve, reject) =>
    globCallback("content/**/*.mdx", (error, entries) => error ? reject(error) : resolve(entries)));
  const dirents = await readdir(root, { withFileTypes: true, recursive: true });
  const contents = Object.fromEntries(dirents.filter(entry => entry.isFile()).map(entry => [
    entry.name, [readFileSync(join(entry.parentPath, entry.name), "utf8"), entry.path === entry.parentPath],
  ]));
  await access(root);
  await access(fr);
  return Response.json({
    viaCallback, viaGlobCallback, streamed, first, contents, exists: [existsSync(root), existsSync(fr)],
    stats: [(await stat(root)).isDirectory(), (await stat(fr)).size],
    names: await readdir(root, { recursive: true }), matches: globSync("content/**/*.mdx"),
    cwdMatches: await Array.fromAsync(glob("**/*.mdx", { cwd: root, withFileTypes: true })).then(
      entries => entries.map(entry => readFileSync(join(entry.parentPath, entry.name), "utf8"))),
  });
}`,
  "src/app/api/runtime-tree/near.txt": "module directory marker",
  "src/app/api/runtime-tree/relative/near.txt": "relative glob marker",
  "src/app/api/runtime-tree/helper.ts": `import { glob } from "node:fs/promises";
export function list(cwd: string) { return Array.fromAsync(glob("*.txt", { cwd })); }`,
  "src/app/api/runtime-tree/route.ts": `import { existsSync, readFileSync } from "node:fs";
import { glob, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { list } from "./helper";
const here = dirname(fileURLToPath(import.meta.url));
export async function GET() {
  const tree = join(process.cwd(), "data-tree");
  const allowed = /^(one|two)\\.txt$/;
  const entries = (await readdir(tree)).filter(f => allowed.test(f)).sort();
  const globbed = (await list(tree)).filter(f => allowed.test(f)).sort();
  const pattern = (await Array.fromAsync(glob("data-tree/*.txt"))).filter(f => allowed.test(f.split("/").pop()!)).sort();
  const relative = await Array.fromAsync(glob("*.txt", { cwd: new URL("./relative/", import.meta.url) }));
  return Response.json({ entries, globbed, pattern, relative, size: (await stat(join(tree, "one.txt"))).size,
    exists: existsSync(tree), marker: readFileSync(join(here, "near.txt"), "utf8") });
}`,
  "data-tree/one.txt": "one",
  "data-tree/remove.txt": "remove after migration",
  "data-tree/ignored.txt": "ignore me",
  "data-tree/newly-ignored.json": "{}",
  "data-tree/.env.fake": "must not ship",
  "data-tree/blob.js": "must not ship",
  "traced/keep.txt": "explicit trace includes override .gitignore",
  "traced/.allowed": "an exactly named generic dotfile",
  ...Object.fromEntries(["traced", "config"].flatMap(dir => unsafeTrace.map(path => [dir + "/" + path, "dummy fixture content"]))),
  "data-tree/service-account-dev.json": "dummy fixture content",
  "config/keep.txt": "explicit runtimeFiles.include",
  "traced/omit.txt": "exclude wins",
  "unselected/only.txt": "no matching route",
  ".env.fake": "blocked even by explicit include",
  ".gitignore": "data-tree/ignored.txt\ntraced/\n",
  "src/app/api/runtime-package/route.ts": `import { createTwoslasher } from "twoslash";
export function GET() {
  const result = createTwoslasher()("const answer: number = 42;\\nconsole.log(answer);", "ts");
  return new Response(result.code);
}`,
};

test(".output copied away from the app's node_modules serves the packages server code require()s: CommonJS, ESM-only and dual, and an unbuilt optional add-on still falls back", options, async () => {
  // Review of d402df21: the require() kept lazy went through createRequire, which Nitro doesn't trace, so a
  // Docker image (which copies .output alone) answered 500 MODULE_NOT_FOUND; a dual package traced by name
  // shipped only its import entry.
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-required-"));
  const away = mkdtempSync(join(tmpdir(), "next-to-start-output-only-"));
  const write = (path: string, contents: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), contents);
  };
  try {
    const pkg = (name: string, extra: object) => JSON.stringify({ name, version: "1.0.0", ...extra });
    write("deps/cjs-dep/package.json", pkg("fixture-cjs-dep", { main: "index.js" }));
    write("deps/cjs-dep/index.js", 'exports.suffix = "+dep";');
    write("deps/cjs/package.json", pkg("fixture-cjs", { main: "lib/index.js", dependencies: { "fixture-cjs-dep": "1.0.0" } }));
    write("deps/cjs/lib/index.js", 'exports.name = "cjs" + require("fixture-cjs-dep").suffix;');
    write("deps/esm/package.json", pkg("fixture-esm", { type: "module", exports: "./index.js" }));
    write("deps/esm/index.js", 'export const name = "esm-only";');
    write("deps/dual/package.json", pkg("fixture-dual", { exports: { import: "./index.mjs", require: "./index.cjs" } }));
    write("deps/dual/index.mjs", 'export const name = "dual import entry (wrong for require)";');
    write("deps/dual/index.cjs", 'exports.name = require("./lib.cjs").name;');
    write("deps/dual/lib.cjs", 'exports.name = "dual require entry";');
    write("deps/native/package.json", pkg("fixture-native", { main: "index.js" }));
    write("deps/native/index.js", 'module.exports = require("./build/Release/addon.node");');
    write("deps/gate/package.json", pkg("fixture-gate", { main: "index.js", optionalDependencies: { "fixture-native": "1.0.0" } }));
    write("deps/gate/index.js", [
      'exports.cjs = () => require("fixture-cjs").name;',
      'exports.esm = () => require("fixture-esm").name;',
      'exports.dual = () => require("fixture-dual").name;',
      'exports.native = () => { try { return require("fixture-native"); } catch { return "native fallback"; } };',
    ].join("\n"));
    const names = ["cjs-dep", "cjs", "esm", "dual", "native", "gate"];
    run(dir, "npm", ["pack", ...names.map((name) => `./deps/${name}`)]);
    const app = JSON.parse(manifest("required-externals"));
    for (const name of names) app.dependencies[`fixture-${name}`] = `file:./fixture-${name}-1.0.0.tgz`;
    write("package.json", JSON.stringify(app));
    // fixture-gate is bundled into the server code (as ssh2 is in codemod-app); what it requires is external.
    write("next.config.ts", `export default { transpilePackages: ["fixture-gate"], serverExternalPackages: ["fixture-cjs", "fixture-esm", "fixture-dual", "fixture-native"] };\n`);
    write("app/layout.tsx", documentLayout);
    write("app/page.tsx", text("Home", "home"));
    for (const kind of ["cjs", "esm", "dual", "native"])
      write(`app/${kind}/page.tsx`, `import gate from "fixture-gate";\nexport const dynamic = "force-dynamic";\nexport default function Page() {\n  return <p id="out">{gate.${kind}()}</p>;\n}\n`);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    buildMigrated(dir);
    // Footprint: the packages server code require()s, and what they depend on, are shipped whole: nothing
    // else of the app's node_modules, and the bundled fixture-gate not at all.
    const { readdirSync, statSync } = await import("node:fs");
    const shipped = join(dir, ".output/server/node_modules");
    assert.deepEqual(readdirSync(shipped).filter((name) => name.startsWith("fixture-")).sort(), ["fixture-cjs", "fixture-cjs-dep", "fixture-dual", "fixture-esm", "fixture-native"]);
    const size = (path: string): number => (statSync(path).isDirectory() ? readdirSync(path).reduce((sum, name) => sum + size(join(path, name)), 0) : statSync(path).size);
    assert.ok(["fixture-cjs", "fixture-cjs-dep", "fixture-dual", "fixture-esm", "fixture-native"].reduce((sum, name) => sum + size(join(shipped, name)), 0) < 16_384, "each is the package's own few files");
    // Only .output, as a Docker image gets it: no node_modules here or in any folder above.
    run(dir, "cp", ["-R", ".output", away]);
    await withBuiltServer(away, { framework: "start" }, async (origin: string) => {
      const out = async (path: string) => {
        const r: Response = await request(origin, path);
        assert.equal(r.status, 200, `${path}: ${r.body.slice(0, 300)}`);
        return r.body.match(/<p id="out">([^<]*)<\/p>/)?.[1];
      };
      assert.equal(await out("/cjs"), "cjs+dep");
      assert.equal(await out("/esm"), "esm-only");
      assert.equal(await out("/dual"), "dual require entry");
      assert.equal(await out("/native"), "native fallback");
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(away, { recursive: true, force: true });
  }
});

test("next/dynamic in a Server Component renders the loaded component on the server, as next start does", options, async () => {
  // apps/website's landing page: a Server Component that loads its sections with next/dynamic. The
  // stand-in called useSyncExternalStore, which React's react-server build doesn't have: the page was a 500.
  await builtApp(
    {
      "package.json": manifest("dynamic-server"),
      "app/layout.tsx": documentLayout,
      "app/page.tsx": `import dynamic from "next/dynamic";\nconst Section = dynamic(() => import("./section").then((mod) => mod.Section));\nconst Widget = dynamic(() => import("./widget"));\nexport default function Page() {\n  return <main><Section /><Widget /></main>;\n}\n`,
      "app/section.tsx": `export function Section() {\n  return <h2>Server section</h2>;\n}\n`,
      "app/widget.tsx": `"use client";\nexport default function Widget() {\n  return <p>Client widget</p>;\n}\n`,
    },
    (dir) =>
      withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        const page: Response = await request(origin, "/");
        assert.equal(page.status, 200, page.body.slice(0, 300));
        assert.match(page.body, /<h2>Server section<\/h2>/);
        assert.match(page.body, /<p>Client widget<\/p>/);
      }),
  );
});

test("unauthenticated server function calls on a built app: forged page context, crafted params and client-set headers get no protected content and run no action a page doesn't include", options, async (t) => {
  // Reviews of 8a820159, 7b942ddb and 7eb37d70. What Next.js 16.2 answers for the same requests (measured
  // on the same fixture, _battle/logs/hint-table-after.md) is the bar: an action runs from a page that
  // includes it and passes proxy.ts (so /public's shared action runs for anyone, on Next.js too), nothing
  // else does; a layout guard doesn't hide its page's own data (Next.js returns /guarded's page payload
  // too), so that one marker is the only one allowed.
  // Which rows guard what (each fails on the code before it): the forged page-context rows on actions,
  // 7eb37d70 (an action ran for any page); /public/new and the new action, ba5f2e0a (the map was frozen at
  // migration); the overlapping /docs routes, 1ff28636 (the stand-in ranked routes itself); the comment in
  // shared-button's import, 1ff28636 (names read by regex); the annotated action and the /vault layout,
  // this commit (an action the map missed ran everywhere; a layout's data came for a URL no page has). The
  // crafted-params and off-site-hint rows on page loaders already held on 7eb37d70.
  const { addAfterMigration, writeHintFixture } = await import("./tools/hint-fixture.mjs");
  const { createRequire } = await import("node:module");
  const { readdirSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-hints-"));
  try {
    writeHintFixture(dir);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    migrateFixture(dir);
    addAfterMigration(dir);
    run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
    // Each server function's id, by its file and name, as the build compiled them.
    const ids = new Map<string, string>();
    const walk = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(folder, e.name)) : e.name.endsWith(".mjs") ? [join(folder, e.name)] : []));
    for (const file of walk(join(dir, ".output/server")))
      for (const m of readFileSync(file, "utf8").matchAll(/createServerRpc\(\{\s*id:\s*"([0-9a-f]+)",\s*name:\s*"([^"]+)",\s*filename:\s*"([^"]+)"/g)) ids.set(`${m[3]}#${m[2]}`, m[1]!);
    const { toJSONAsync } = createRequire(join(dir, "package.json"))("seroval") as { toJSONAsync: (value: unknown) => Promise<unknown> };
    const effects = () => (existsSync(join(dir, "effects.log")) ? readFileSync(join(dir, "effects.log"), "utf8").split("\n").filter(Boolean) : []);
    const caller = (origin: string, known: Map<string, string>) => async (fn: string, { hint, data, headers = {} }: { hint?: string; data: unknown; headers?: Record<string, string> }) => {
        const id = known.get(fn);
        assert.ok(id, `no server function ${fn}: ${[...known.keys()].join(", ")}`);
        const payload = JSON.stringify(await toJSONAsync({ data }));
        const post = fn.includes("$fn");
        const url = `${origin}/_serverFn/${id}${post ? "" : `?${new URLSearchParams({ payload })}`}`;
        const before = effects().length;
        const response = await fetch(url, {
          method: post ? "POST" : "GET",
          redirect: "manual",
          // A same-origin browser's fetch metadata, which Start's CSRF check (src/start/next-page-request.ts) requires:
          // these calls are an unauthenticated client on the app's own origin, not a cross-site page.
          headers: { "x-tsr-serverFn": "true", accept: "application/x-ndjson, application/json", "sec-fetch-site": "same-origin", ...(post ? { "content-type": "application/json" } : {}), ...(hint === undefined ? {} : { "x-next-to-start-page": hint }), ...headers },
          body: post ? payload : undefined,
        });
        const body = await response.text();
        return { body, markers: [...new Set(body.match(/[A-Z]+-SECRET(-[A-Z]+)?|SECRET-[A-Z]+/g) ?? [])], ran: effects().slice(before) };
      };
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      const call = caller(origin, ids);
      const forgedHints = [undefined, "/admin", "/public", "/self", "/public/new", "//evil.example/admin", "/%2F%2Fevil.example", "/\\evil.example"];
      const forgedHeaders = { "x-pathname": "/public", "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" };
      // Data functions: no protected content, whatever the page context or headers say.
      for (const fn of ["src/routes/admin/index.tsx#loadPage", "src/routes/self/index.tsx#loadPage", "src/routes/guarded/route.tsx#guardLayout", "src/routes/guarded/route.tsx#loadLayout"])
        for (const hint of forgedHints)
          for (const headers of [{}, forgedHeaders]) {
            const r = await call(fn, { hint, data: { params: {} }, headers });
            assert.deepEqual(r.markers, [], `${fn} hint ${hint} ${JSON.stringify(headers)}: ${r.body.slice(0, 200)}`);
          }
      const guardedPage = await call("src/routes/guarded/index.tsx#loadPage", { hint: "/public", data: { params: {} } });
      assert.deepEqual(guardedPage.markers.filter((m) => m !== "SECRET-LAYOUT"), [], "as on Next.js, only the layout-guarded page's own payload");
      // Overlapping routes, decided by the app's router: /docs/intro is the [slug] page's, so the checks run
      // for it there, and the catch-all called for it is refused; the catch-all's own URLs still work.
      const slugPage = [...ids.keys()].find((key) => /^src\/routes\/docs\/\$slug[^#]*#loadPage$/.test(key))!;
      assert.match((await call(slugPage, { hint: "/docs/intro", data: { params: { slug: "intro" } } })).body, /Doc intro x-pathname=\/docs\/intro/);
      assert.doesNotMatch((await call("src/routes/docs/$.tsx#loadPage", { hint: "/docs/intro", data: { params: { _splat: "intro" } } })).body, /Docs catch-all/);
      assert.match((await call("src/routes/docs/$.tsx#loadPage", { hint: "/docs/a/b", data: { params: { _splat: "a/b" } } })).body, /Docs catch-all a\/b x-pathname=\/docs\/a\/b/);
      // Crafted catch-all params that would leave the route are refused; the route itself still answers.
      assert.match((await call("src/routes/docs/$.tsx#loadPage", { data: { params: { _splat: "a/b" } } })).body, /Docs/);
      for (const _splat of ["../admin", "x/../../admin", "..", "%2E%2E/admin"]) {
        const r = await call("src/routes/docs/$.tsx#loadPage", { hint: "/admin", data: { params: { _splat } } });
        assert.doesNotMatch(r.body, /SECRET/, _splat);
      }
      // Actions: they run only for a page that includes them and passes proxy.ts.
      const shared = "app/shared-actions.ts#sharedAction$fn";
      for (const hint of [undefined, "/admin", "/self", "/", "/public/extra", "//evil.example/public", "/%2F%2Fevil.example"])
        for (const headers of [{}, forgedHeaders]) {
          const r = await call(shared, { hint, data: ["x"], headers });
          assert.deepEqual([r.markers, r.ran], [[], []], `shared action, hint ${hint} ${JSON.stringify(headers)}: ${r.body.slice(0, 200)}`);
        }
      assert.deepEqual((await call(shared, { hint: "/public", data: ["public"] })).ran, ["shared public"], "from the public page, as on Next.js");
      // Added after the migration, without running it again: a page using the shared action, and a new action on /public.
      assert.deepEqual((await call(shared, { hint: "/public/new", data: ["new"] })).ran, ["shared new"]);
      assert.deepEqual((await call("app/more-actions.ts#moreAction$fn", { hint: "/public", data: [] })).ran, ["more"]);
      for (const hint of ["/admin", "/self", undefined])
        assert.deepEqual((await call("app/more-actions.ts#moreAction$fn", { hint, data: [] })).ran, [], `new action, hint ${hint}`);
      // A Server Component's <form action> (/admin) and a root layout provider's action (every page): the
      // browser sends them through the Flight dispatch, which carries the page too (the battle harness
      // checks that with a browser); here, what an unauthenticated client gets from them.
      for (const hint of [undefined, "/admin", "/public", "/self"])
        assert.deepEqual((await call("app/admin-actions.ts#adminFormAction$fn", { hint, data: [] })).ran, [], `admin form action, hint ${hint}`);
      assert.deepEqual((await call("app/root-actions.ts#rootAction$fn", { hint: "/public", data: [] })).ran, ["root"], "the root layout's action from a public page, as on Next.js");
      for (const hint of [undefined, "/admin", "//evil.example/public"])
        assert.deepEqual((await call("app/root-actions.ts#rootAction$fn", { hint, data: [] })).ran, [], `root action, hint ${hint}`);
      // An action whose export has a type annotation (written after the migration, used only on /admin).
      for (const hint of [undefined, "/admin", "/public", "/self"])
        assert.deepEqual((await call("app/typed-actions.ts#typedAction$fn", { hint, data: [] })).ran, [], `typed action, hint ${hint}`);
      // A layout whose data is protected only through its pages: proxy.ts covers /vault/..., and no /vault page exists.
      // Next.js answers /vault with the root not-found; Start answers 404 but renders it inside the /vault
      // layout, whose content comes along. Route emission (not these checks): expected to fail until fixed.
      await t.test("a layout's URL with no page there doesn't render the layout", { todo: "route emission: the 404 renders inside the layout" }, async () => {
        const direct = await request(origin, "/vault");
        assert.equal(direct.status, 404);
        assert.doesNotMatch(direct.body, /SECRET-VAULT/);
      });
      const vault = [...ids.keys()].filter((key) => key.startsWith("src/routes/vault/route."));
      assert.ok(vault.length, "the /vault layout has a server function");
      for (const fn of vault)
        for (const hint of [undefined, "/vault", "/public", "/vault/inside", "/vault/nothing"]) {
          const r = await call(fn, { hint, data: { params: {} } });
          assert.deepEqual(r.markers, [], `${fn} hint ${hint}: ${r.body.slice(0, 200)}`);
        }
      // An action id the server doesn't have, called same-origin (Start's CSRF check answers 403 before that otherwise): 404, as Next.js answers.
      assert.equal((await fetch(`${origin}/_serverFn/${"0".repeat(64)}`, { method: "POST", headers: { "x-tsr-serverFn": "true", "content-type": "application/json", "sec-fetch-site": "same-origin" }, body: "{}" })).status, 404);
      // A cross-origin form post (what another site's <form> can send: no custom header) runs no action.
      // Next.js refuses an action POST whose Origin isn't the host's.
      for (const body of [new URLSearchParams({ from: "evil" }), (() => { const form = new FormData(); form.set("from", "evil"); return form; })()]) {
        const before = effects().length;
        const response = await fetch(`${origin}/_serverFn/${ids.get(shared)}`, { method: "POST", redirect: "manual", headers: { origin: "https://evil.example" }, body });
        await response.text();
        assert.deepEqual(effects().slice(before), [], `cross-origin ${body instanceof FormData ? "multipart" : "urlencoded"} form post`);
      }
      // The rules run for the URL the router builds for its match, never the hint as spelled (review of
      // c26e12d8: a router matching /ADMIN would have unlocked /admin's data and actions).
      for (const hint of ["/ADMIN", "/%61dmin", "/admin/", "/./admin", "/Admin?x=1"]) {
        assert.deepEqual((await call("src/routes/admin/index.tsx#loadPage", { hint, data: { params: {} } })).markers, [], `admin data, hint ${hint}`);
        assert.deepEqual((await call(shared, { hint, data: ["x"] })).ran, [], `shared action, hint ${hint}`);
      }
      // A route file written after the migration with createFileRoute under another name (review of
      // c26e12d8: the map missed its route id and its data function ran as an ordinary one).
      for (const hint of [undefined, "/admin/extra", "/public", "/ADMIN/extra"])
        assert.deepEqual((await call("src/routes/admin/extra/index.tsx#loadExtra", { hint, data: { params: {} } })).markers, [], `aliased route, hint ${hint}`);
      // A server function in a file the router ignores (src/routes/admin/extra/-data.ts): the build doesn't
      // stop on it, and it runs only for a page whose routes import it, under that page's rules.
      const helper = "src/routes/admin/extra/-data.ts#loadHelper";
      for (const hint of [undefined, "/admin/extra", "/public", "/ADMIN/extra"])
        assert.deepEqual((await call(helper, { hint, data: undefined })).markers, [], `helper, hint ${hint}`);
      assert.deepEqual((await call(helper, { hint: "/admin/extra", data: undefined, headers: { cookie: "session=ok" } })).markers, ["SECRET-HELPER"], "signed in, from the page that imports it");
      assert.deepEqual((await call(helper, { hint: "/public", data: undefined, headers: { cookie: "session=ok" } })).markers, [], "signed in, from a page that doesn't");
      // Morphic (miurla/morphic): its prettier writes no semicolons, so the build's map never reached the
      // server and every action answered "Server action not found", sign-up and feedback included. With the
      // map, sign-up runs from its page (a server page -> client form -> action, all through @/ paths), and
      // feedback from any page (root layout -> client header -> client modal -> action).
      const signUp = "lib/actions/auth.ts#signUp$fn";
      const feedback = "lib/actions/site-feedback.ts#submitFeedback$fn";
      assert.deepEqual((await call(signUp, { hint: "/signup", data: [{ email: "a@example.com", token: "t1" }] })).ran, ["signup a@example.com"], "sign-up from its page");
      for (const hint of ["/", "/public", "/signup"])
        assert.deepEqual((await call(feedback, { hint, data: [{ sentiment: "positive", message: "hi", pageUrl: hint }] })).ran, [`feedback hi ${hint}`], `feedback from ${hint}`);
      // Strict, as before: sign-up from a page that doesn't import it is refused, and the client is told
      // only what Next.js tells it about an action it doesn't know, nothing of the app's files.
      const elsewhere = await call(signUp, { hint: "/public", data: [{ email: "x@example.com" }] });
      assert.deepEqual(elsewhere.ran, [], "sign-up from /public");
      assert.match(elsewhere.body, /Server action not found/);
      assert.doesNotMatch(elsewhere.body, /lib\/actions|isn't part of|src\/routes/);
      // A URL no page matches still renders the root layout, so its header's feedback runs there (under
      // proxy.ts for that URL, which sends /admin/... to login); a page's action doesn't.
      assert.deepEqual((await call(feedback, { hint: "/nope", data: [{ sentiment: "positive", message: "hi", pageUrl: "/nope" }] })).ran, ["feedback hi /nope"], "feedback on a 404");
      assert.deepEqual((await call(feedback, { hint: "/admin/nope", data: [{ sentiment: "positive", message: "hi", pageUrl: "x" }] })).ran, [], "feedback on a 404 under /admin");
      assert.deepEqual((await call(signUp, { hint: "/nope", data: [{ email: "n@example.com" }] })).ran, [], "sign-up on a 404");
      // A document request with a client's x-middleware-subrequest and x-pathname: proxy.ts still runs.
      const forgedPage = await request(origin, "/admin", { headers: forgedHeaders });
      assert.equal(forgedPage.status, 307);
      assert.doesNotMatch(forgedPage.body, /SECRET/);
      // Signed in, the Server Component form action reads its field: FormData arrives as a plain object
      // today (the owner's form bug), so this fails until that fix merges.
      await t.test("a signed-in form action gets its FormData", { todo: "owner: FormData reaches actions as a plain object" }, async () => {
        const signedIn = await call("app/admin-actions.ts#adminFormAction$fn", { hint: "/admin", data: [{ note: "hi" }], headers: { cookie: "session=ok" } });
        assert.deepEqual(signedIn.ran, ["admin form hi"]);
      });
    });
    // The same build without its map (the Nitro plugin that hands it over removed): route functions and
    // actions are refused, not run as ordinary server functions.
    const entry = join(dir, ".output/server/index.mjs");
    const handOver = "if (PAGES) globalThis.__nextToStartServerFunctionPages = PAGES;";
    assert.ok(readFileSync(entry, "utf8").includes(handOver), "the map's hand-over is in the server");
    writeFileSync(entry, readFileSync(entry, "utf8").replace(handOver, ""));
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      const call = caller(origin, ids);
      for (const hint of [undefined, "/admin", "/public"])
        assert.deepEqual((await call("src/routes/admin/index.tsx#loadPage", { hint, data: { params: {} } })).markers, [], `no map: admin data, hint ${hint}`);
      assert.deepEqual((await call("src/routes/admin/extra/index.tsx#loadExtra", { hint: "/admin/extra", data: { params: {} } })).markers, []);
      assert.deepEqual((await call("app/shared-actions.ts#sharedAction$fn", { hint: "/public", data: ["x"] })).ran, [], "no map: no action runs");
    });
    // vite dev with its map deleted, then corrupt: the same.
    await withBuiltServer(dir, { framework: "dev", ready: "/public" }, async (origin: string) => {
      const devIds = new Map<string, string>();
      for (const [file, names] of [["src/routes/admin/index.tsx", ["loadPage"]], ["src/routes/admin/extra/index.tsx", ["loadExtra"]]] as const) {
        const client = await (await fetch(`${origin}/${file}`)).text();
        const found = [...client.matchAll(/createClientRpc\(\s*"([^"]+)"/g)].map((m) => m[1]!);
        names.forEach((name, i) => found[i] && devIds.set(`${file}#${name}`, found[i]!));
      }
      assert.equal(devIds.size, 2, "the dev client modules name both server functions");
      const call = caller(origin, devIds);
      const map = join(dir, "node_modules/.next-to-start/server-function-pages.json");
      for (const fn of devIds.keys()) await call(fn, { hint: "/admin", data: { params: {} } });
      for (const damage of ["deleted", "corrupt", "empty"]) {
        if (damage === "deleted") rmSync(map, { force: true });
        else writeFileSync(map, damage === "corrupt" ? "{" : "{}");
        for (const fn of devIds.keys())
          for (const hint of [undefined, "/admin", "/public"])
            assert.deepEqual((await call(fn, { hint, data: { params: {} } })).markers, [], `dev, map ${damage}: ${fn} hint ${hint}`);
      }
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The combined app's URLs, answered as next start answers them. */
async function comboProbes(origin: string) {
      const get = (path: string): Promise<Response> => request(origin, path);
      const page = async (path: string, status: number, body: RegExp) => {
        const r = await get(path);
        assert.equal(r.status, status, path);
        assert.match(r.headers["content-type"] ?? "", /^text\/html/, path);
        assert.match(r.body, body, path);
        return r;
      };
      await page("/", 200, /<h1>Home<\/h1>/);
      await page("/about", 200, /<title>About \| Combo<\/title>[\s\S]*About page/);
      await page("/blog/hello", 200, /<title>Post hello \| Combo<\/title>[\s\S]*Post <!-- -->hello|Post hello/);
      await page("/acme/settings", 200, /Settings for <!-- -->acme|Settings for acme/);
      await page("/docs", 200, /Docs <!-- -->index|Docs index/);
      await page("/docs/a/b", 200, /Docs <!-- -->a\/b|Docs a\/b/);
      await page("/shop/x/y", 200, /Shop <!-- -->x\/y|Shop x\/y/);
      // A required catch-all without a segment, and a URL no route serves: the root not-found UI.
      await page("/shop", 404, /Root not found/);
      await page("/nope", 404, /Root not found/);
      const files = await get("/files/x/y");
      assert.equal(files.status, 200);
      assert.equal(files.body, "files x/y");
      const item = await get("/api/items/7?q=z");
      assert.deepEqual(JSON.parse(item.body), { id: "7", q: "z" });
      assert.equal(item.headers["x-api"], "1", "next.config headers");
      assert.equal(item.headers["x-proxy"], "/api/items/7", "proxy.ts ran");
      const legacy = await get("/api/legacy?q=1");
      assert.deepEqual(JSON.parse(legacy.body), { method: "GET", q: "1" });
      const old = await get("/old");
      assert.equal(old.status, 307, "next.config redirect, not permanent");
      assert.match(old.headers.location ?? "", /\/about$/);
      const robots = await get("/robots.txt");
      assert.equal(robots.status, 200);
      assert.match(robots.body, /User-Agent: \*\nAllow: \//);
      // A route handler on a CommonJS package from npm: the deployed server must carry it.
      const duration = await get("/api/ms");
      assert.equal(duration.status, 200, duration.body.slice(0, 300));
      assert.deepEqual(JSON.parse(duration.body), { ms: 7_200_000 });
      const missing: string[] = [];
      for (const [path, marker] of [
        ["/api/runtime-cwd", "cwd content shipped"],
        ["/api/runtime-module", "module content shipped"],
        ["/api/runtime-package", "console.log(answer)"],
      ] as const) {
        const result = await get(path);
        if (result.status !== 200 || !result.body.includes(marker))
          missing.push(`${path}: ${result.status} ${result.body.slice(0, 300)}`);
      }
      assert.deepEqual(missing, [], "each runtime file must resolve");
      assert.deepEqual(JSON.parse((await get("/api/runtime-tree")).body), {
        entries: ["one.txt", "two.txt"], globbed: ["one.txt", "two.txt"], pattern: ["data-tree/one.txt", "data-tree/two.txt"],
        relative: ["near.txt"], size: 3, exists: true, marker: "module directory marker",
      });
}

async function checkReadAfterWrite(origin: string) {
  const fresh: Response = await request(origin, "/api/runtime-cwd", { method: "POST" });
  assert.equal(fresh.status, 200, fresh.body);
  assert.equal(fresh.body, "just written");
}

async function checkRuntimeListing(origin: string, en: string, uploaded = false) {
  const result: Response = await request(origin, "/api/runtime-listing");
  assert.equal(result.status, 200, result.body);
  const listing = JSON.parse(result.body);
  const files = ["en.mdx", "fr.mdx", ...(uploaded ? ["fresh.mdx"] : []), "nested/extra.mdx"];
  const matches = files.map(file => "content/examples/" + file);
  assert.deepEqual(listing.viaCallback, ["en.mdx", "fr.mdx", ...(uploaded ? ["fresh.mdx"] : []), "nested"]);
  assert.deepEqual(listing.streamed, ["en.mdx", "fr.mdx", ...(uploaded ? ["fresh.mdx"] : []), "nested/", "extra.mdx"]);
  assert.deepEqual(listing.names, ["en.mdx", "fr.mdx", ...(uploaded ? ["fresh.mdx"] : []), "nested", "nested/extra.mdx"]);
  assert.deepEqual(listing.matches, matches);
  assert.deepEqual(listing.viaGlobCallback, matches);
  assert.deepEqual(listing.cwdMatches, [en, "packaged French", ...(uploaded ? ["just written"] : []), "packaged nested"]);
  assert.deepEqual(listing.contents, {
    "en.mdx": [en, true], "fr.mdx": ["packaged French", true],
    "extra.mdx": ["packaged nested", true], ...(uploaded ? { "fresh.mdx": ["just written", true] } : {}),
  });
  assert.deepEqual(listing.exists, [true, true]);
  assert.deepEqual(listing.stats, [true, "packaged French".length]);
  assert.equal(listing.first, "en.mdx");
}

test("the combined app serves fresh bounded runtime trees, module data and Twoslash from .output alone and other working directories", options, async () => {
  await builtApp(COMBO, async (dir, log) => {
    for (const prefix of ["traced", "config"]) {
      for (const path of unsafeTrace) assert.ok(log.includes(`[runtime files] refused trace match "${prefix}/${path}"`), `${prefix}/${path}`);
      for (const path of credentials) assert.ok(log.includes(`[runtime files] refused trace include ./${prefix}/${path}`), `${prefix}/${path} exact`);
    }
    for (const pattern of ["../outside.txt", "/etc/hosts", "./node_modules/**", "./.env.fake"])
      assert.ok(log.includes(`[runtime files] refused trace include ${pattern}`), pattern);
    assert.ok(log.includes("[runtime files] refused trace include symlink ./traced/outbound.txt"));
    writeFileSync(join(dir, "content/examples/en.mdx"), "cwd content shipped, then edited live");
    writeFileSync(join(dir, "src/app/api/runtime-module/data.txt"), "module content shipped, then edited live");
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      await comboProbes(origin);
      assert.equal((await request(origin, "/api/runtime-cwd")).body, "cwd content shipped, then edited live");
      assert.equal((await request(origin, "/api/runtime-module")).body, "module content shipped, then edited live");
      // Nothing marks a checkout deletion versus a partial volume mount; it reveals the snapshot.
      rmSync(join(dir, "content/examples/fr.mdx"));
      await checkReadAfterWrite(origin);
      await checkRuntimeListing(origin, "cwd content shipped, then edited live", true);
    });
    // As the Dockerfile rewrite ships it: only .output, in a folder with no node_modules above it.
    const isolated = mkdtempSync(join(tmpdir(), "next-to-start-output-"));
    const unrelated = mkdtempSync(join(tmpdir(), "next-to-start-unrelated-"));
    const site = join(isolated, "app", "apps", "web");
    try {
      mkdirSync(site, { recursive: true });
      cpSync(join(dir, ".output"), join(site, ".output"), { recursive: true, dereference: true });
      const assets = join(site, ".output", "runtime-files");
      for (const path of ["content/examples/en.mdx", "data-tree/one.txt", "data-tree/two.txt", "traced/keep.txt", "traced/.allowed", "config/keep.txt"])
        assert.ok(existsSync(join(assets, path)), path);
      for (const path of ["content/examples/delete-me.mdx", "content/examples/fresh.mdx", "data-tree/remove.txt", "data-tree/ignored.txt", "data-tree/.env.fake",
        "data-tree/blob.js", "data-tree/link.txt", "data-tree/newly-ignored.json", "data-tree/service-account-dev.json",
        "traced/omit.txt", "traced/outbound.txt", "unselected/only.txt", ".env.fake", "node_modules",
        ...["traced", "config"].flatMap(prefix => unsafeTrace.map(path => `${prefix}/${path}`))])
        assert.ok(!existsSync(join(assets, path)), path);
      for (let dir = isolated;; dir = dirname(dir)) {
        assert.ok(!existsSync(join(dir, "node_modules")), dir);
        if (dir === dirname(dir)) break;
      }
      // The runner may reuse the build stage's absolute directory but have only .output.
      for (const entry of readdirSync(dir)) {
        if (entry !== ".output") rmSync(join(dir, entry), { recursive: true, force: true });
      }
      assert.deepEqual(readdirSync(dir), [".output"]);
      await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        await comboProbes(origin);
        await checkRuntimeListing(origin, "cwd content shipped");
        mkdirSync(join(dir, "content/examples"), { recursive: true });
        await checkRuntimeListing(origin, "cwd content shipped");
        await checkReadAfterWrite(origin);
        await checkRuntimeListing(origin, "cwd content shipped", true);
        mkdirSync(join(dir, "data-tree"));
        writeFileSync(join(dir, "data-tree/one.txt"), "live contents");
        const tree = JSON.parse((await request(origin, "/api/runtime-tree")).body);
        assert.deepEqual(tree.entries, ["one.txt", "two.txt"]);
        assert.deepEqual(tree.globbed, ["one.txt", "two.txt"]);
        assert.deepEqual(tree.pattern, ["data-tree/one.txt", "data-tree/two.txt"]);
        assert.equal(tree.size, 13);
        mkdirSync(join(dir, "src/app/api/runtime-module"), { recursive: true });
        writeFileSync(join(dir, "src/app/api/runtime-module/data.txt"), "incidental baked-path contents");
        assert.equal((await request(origin, "/api/runtime-module")).body, "module content shipped");
      });
      // Reject absolute paths back to the build checkout in the relocated case too.
      rmSync(dir, { recursive: true, force: true });
      for (const cwd of [site, join(isolated, "app"), unrelated]) {
        await withBuiltServer(site, { framework: "start", cwd }, async (origin: string) => {
          await comboProbes(origin);
          mkdirSync(join(cwd, "content/examples"), { recursive: true });
          await checkRuntimeListing(origin, "cwd content shipped");
          await checkReadAfterWrite(origin);
          writeFileSync(join(cwd, "content/examples/en.mdx"), "unpackaged conflict");
          await checkRuntimeListing(origin, "unpackaged conflict", true);
          assert.equal((await request(origin, "/api/runtime-cwd")).body, "unpackaged conflict");
          assert.equal((await request(origin, "/api/runtime-module")).body, "module content shipped");
        });
      }
    } finally {
      rmSync(isolated, { recursive: true, force: true });
      rmSync(unrelated, { recursive: true, force: true });
    }
  }, dir => {
    writeFileSync(join(dir, "content/examples/en.mdx"), "cwd content shipped");
    rmSync(join(dir, "content/examples/delete-me.mdx"));
    writeFileSync(join(dir, "data-tree/two.txt"), "two");
    rmSync(join(dir, "data-tree/remove.txt"));
    appendFileSync(join(dir, ".gitignore"), "data-tree/newly-ignored.json\n");
    symlinkSync(join(dir, "traced/keep.txt"), join(dir, "data-tree/link.txt"));
    symlinkSync(process.execPath, join(dir, "traced/outbound.txt"));
    const config = join(dir, "vite.config.ts");
    writeFileSync(config, readFileSync(config, "utf8").replace("include: [] as string[]",
      `include: ${JSON.stringify(["config/**", ...credentials.map(path => "./config/" + path)])} as string[]`));
  });
});

test("runtime file limits fail a real build unless explicitly raised or switched to warn", options, async () => {
  await builtApp({
    "package.json": manifest("runtime-limits"),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home"),
    "app/api/big/route.ts": `import { readdir } from "node:fs/promises";
import { join } from "node:path";
export async function GET() { return Response.json(await readdir(join(process.cwd(), "big"))); }`,
    "big/seed.txt": "seed",
    "huge/seed.txt": "seed",
    "many/seed.txt": "seed",
  }, async dir => {
    const config = join(dir, "vite.config.ts");
    const original = readFileSync(config, "utf8");
    const artifact = join(dir, ".output", "runtime-files");
    const update = (settings: { limit?: number; warn?: boolean; include?: string[] }) => {
      rmSync(join(dir, ".output"), { recursive: true, force: true });
      writeFileSync(config, original.replace("maxFilesPerDirectory: 256", `maxFilesPerDirectory: ${settings.limit ?? 256}`)
        .replace('onLimit: "error"', `onLimit: ${JSON.stringify(settings.warn ? "warn" : "error")}`)
        .replace("include: [] as string[]", `include: ${JSON.stringify(settings.include ?? [])} as string[]`));
      return viteBuild(dir);
    };
    for (let i = 0; i < 256; i++) writeFileSync(join(dir, `big/${i}.txt`), "extra");
    const overDirectory = "[runtime files] not copied big: 257 files, 1284 bytes; runtimeFiles.maxFilesPerDirectory is 256 (review and raise it in vite.config or add an explicit include); set runtimeFiles.onLimit: \"warn\" in vite.config to build without this group";
    const failed = update({});
    assert.equal(failed.status, 1);
    assert.ok(failed.log.includes(overDirectory));
    const raised = update({ limit: 257 });
    assert.equal(raised.status, 0, raised.log);
    assert.ok(existsSync(join(artifact, "big/255.txt")));
    truncateSync(join(dir, "huge/seed.txt"), 50_000_001);
    const byteLimit = update({ include: ["huge/**"] });
    assert.equal(byteLimit.status, 1);
    assert.match(byteLimit.log, /1 files, 50000001 bytes; hard total limit is 5000 files \/ 50000000 bytes/);
    for (let i = 0; i < 5000; i++) writeFileSync(join(dir, `many/${i}.txt`), "");
    const fileLimit = update({ include: ["many/**"] });
    assert.equal(fileLimit.status, 1);
    assert.match(fileLimit.log, /5001 files, 4 bytes; hard total limit is 5000 files \/ 50000000 bytes/);
    const warn = update({ warn: true, include: ["huge/**", "many/**"] });
    assert.equal(warn.status, 0, warn.log);
    assert.ok(warn.log.includes(overDirectory));
    assert.match(warn.log, /5002 files, 50000005 bytes; hard total limit is 5000 files \/ 50000000 bytes/);
    for (const path of ["huge", "many", "big"]) assert.ok(!existsSync(join(artifact, path)), path);
  });
});

test("runtime file inference uses parent repo excludes and falls back when Git is missing or broken", options, async () => {
  const gitOnly = ["info.txt", "global.txt"];
  const ignored = ["root.txt", "nested/hide.txt", "tracked.txt", "parent.txt"];
  const allowed = ["public.txt", "nested/keep.txt", "explicit.txt"];
  await builtApp({
    "package.json": manifest("runtime-git-excludes"),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home"),
    "app/api/data/route.ts": `import { readdir } from "node:fs/promises";
import { join } from "node:path";
export async function GET() { return Response.json(await readdir(join(process.cwd(), "data"))); }`,
    "app/api/more/route.ts": `import { readdir } from "node:fs/promises";
import { join } from "node:path";
export async function GET() { return Response.json(await readdir(join(process.cwd(), "more"))); }`,
    "more/live.txt": "data",
    "more/parent.txt": "ignore",
    "next.config.js": `export default { outputFileTracingIncludes: { "/api/data": ["data/explicit.txt"] } };`,
    ".gitignore": "data/root.txt\ndata/tracked.txt\ndata/explicit.txt\n",
    "data/nested/.gitignore": "*.txt\n!keep.txt\n",
    ...Object.fromEntries([...gitOnly, ...ignored, ...allowed].map(path => [`data/${path}`, "data"])),
  }, async dir => {
    const artifactDir = join(dir, ".output", "runtime-files", "data");
    const copied = (path: string) => existsSync(join(artifactDir, path));
    for (const path of allowed) assert.ok(copied(path), path);
    for (const path of [...ignored, ...gitOnly]) assert.ok(!copied(path), path);
    const root = dirname(dir);
    const warning = /\[runtime files\] git check-ignore failed/g;
    const fallback = (reason?: RegExp, env?: NodeJS.ProcessEnv) => {
      rmSync(join(dir, ".output"), { recursive: true, force: true });
      const result = viteBuild(dir, env);
      assert.equal(result.status, 0, result.log);
      assert.equal([...result.log.matchAll(warning)].length, reason ? 1 : 0, result.log);
      if (reason) assert.match(result.log, reason);
      for (const path of [...allowed, ...gitOnly]) assert.ok(copied(path), path);
      for (const path of ignored) assert.ok(!copied(path), path);
      assert.ok(existsSync(join(artifactDir, "../more/live.txt")));
      assert.ok(!existsSync(join(artifactDir, "../more/parent.txt")));
    };
    const bin = join(root, "bin-without-git");
    mkdirSync(bin);
    symlinkSync(process.execPath, join(bin, "node"));
    fallback(/spawnSync git ENOENT/, { PATH: bin });
    renameSync(join(root, ".git"), join(root, ".saved-git"));
    writeFileSync(join(root, ".git"), "gitdir: former-build-stage/worktree\n");
    fallback(/not a git repository/);
    rmSync(join(root, ".git"));
    fallback();
  }, dir => {
    const root = dirname(dir);
    run(root, "git", ["init", "--quiet"]);
    run(root, "git", ["add", "-f", "--", "app/data/tracked.txt"]);
    appendFileSync(join(root, ".git/info/exclude"), "\n/app/data/info.txt\n");
    writeFileSync(join(root, ".gitignore"), "/app/data/parent.txt\n/app/more/parent.txt\n");
    const global = join(root, "global-excludes");
    writeFileSync(global, "/app/data/global.txt\n");
    run(root, "git", ["config", "--local", "core.excludesFile", global]);
  }, "app");
});

// The built server never evaluates next.config (src/start/next-config-at-build.ts): its options come from the build
// phase, as Next.js's standalone output's serialized config does.
test("a next.config function of the phase gets the build phase in vite build, and the built server never calls it", options, async () => {
  await builtApp(
    {
      "package.json": manifest("phases"),
      "next.config.js": `import { appendFileSync } from "node:fs";\nexport default (phase) => {\n  appendFileSync("phases.log", phase + "\\n");\n  return { env: { CONFIG_PHASE: phase } };\n};\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "home"),
    },
    async (dir) => {
      const phases = () => (existsSync(join(dir, "phases.log")) ? readFileSync(join(dir, "phases.log"), "utf8").trim().split("\n") : []);
      assert.ok(phases().includes("phase-production-build"), phases().join(", "));
      assert.ok(!phases().includes("phase-production-server"), "the build doesn't take the server's phase");
      const before = phases().length;
      await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        assert.equal((await request(origin, "/")).status, 200);
      });
      assert.deepEqual(phases().slice(before), [], "the built server doesn't call the config");
    },
  );
});

test("a register() that rejects: the server keeps running, every request is a 500, the hook's error is logged, and no unhandled rejection", options, async () => {
  await builtApp(
    {
      "package.json": manifest("instrumentation"),
      "instrumentation.ts": `export async function register() {\n  await new Promise((resolve) => setTimeout(resolve, 300));\n  throw new Error("db down");\n}\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "home"),
      "app/api/ping/route.ts": `export function GET() {\n  return Response.json("pong");\n}\n`,
    },
    async (dir) => {
      let log = "";
      await withBuiltServer(dir, { framework: "start", onServerLog: (text: string) => { log += text; } }, async (origin: string) => {
        assert.equal((await request(origin, "/")).status, 500);
        assert.equal((await request(origin, "/api/ping")).status, 500);
      });
      assert.match(log, /An error occurred while loading instrumentation hook: db down/);
      assert.doesNotMatch(log, /unhandledRejection/);
    },
  );
});

// December 16: the migration's Start entry (src/start/next-page-request.ts) switched off Start's default CSRF
// middleware, which Start installs only for apps without an entry, so a cross-site form post ran any server
// function. The entry lists Start's own middleware again. Differential test: the control is the same migrated app
// built without the entry (Start installs its default itself); every request in the matrix gets the same answer
// from both, for a server action (POST) and an ordinary server function, the page's data function (GET), and
// through a proxy that rewrites the Host. Then with app.config's allowedOrigins set, only rows whose Origin is a
// listed host change.
test("server functions answer every cross-site and same-origin request exactly as stock TanStack Start does, and an allowedOrigins host only adds its own rows", options, async () => {
  const files = {
    "package.json": manifest("csrf"),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home", "home"),
    "app/act/actions.ts": `"use server";\nexport async function ping() {\n  const { appendFileSync } = await import("node:fs");\n  appendFileSync("actions.log", "ping\\n");\n}\n`,
    "app/act/button.tsx": `"use client";\nexport function Button({ act }: { act: () => Promise<void> }) {\n  return <button onClick={() => act()}>ping</button>;\n}\n`,
    // Async, so the route reads it through a server function (GET) besides the action (POST).
    "app/act/page.tsx": `import { ping } from "./actions";\nimport { Button } from "./button";\nexport default async function Page() {\n  const { appendFileSync } = await import("node:fs");\n  appendFileSync("actions.log", "loader\\n");\n  return <Button act={ping} />;\n}\n`,
  };
  const { createServer, request: forward } = await import("node:http");
  type Row = { label: string; method: "POST" | "GET"; headers: Record<string, string>; via?: "proxy" | "proxy+xfh"; body?: string; type?: string };
  type Answer = { status: number; ran: boolean };
  /** Runs `rows` against the built app in `dir`: each row's status and whether the function ran. */
  const answers = async (dir: string, rows: (origin: string, proxy: string) => Row[]) => {
    const logFile = join(dir, "actions.log");
    const lines = () => (existsSync(logFile) ? readFileSync(logFile, "utf8").split("\n").filter(Boolean) : []);
    const out = new Map<string, Answer>();
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      const call = async (base: string, path: string, method: string, headers: Record<string, string>, body?: BodyInit) => {
        const before = lines().length;
        // The page the call comes from, as the browser names it: the page checks (src/start/next/request.ts) run an
        // action only for a page that includes it. Without the entry (the control) nothing reads it.
        headers = { "x-next-to-start-page": "/act", ...headers };
        const response = await fetch(`${base}${path}`, { method, headers, body: method === "GET" ? undefined : body ?? new FormData(), redirect: "manual" });
        await response.text();
        await new Promise((resolve) => setTimeout(resolve, 40));
        return { status: response.status, ran: lines().length > before, what: lines().slice(before).join(" ") };
      };
      // The ids are in the browser bundle and the page, where a cross-site attacker can read them too.
      const assets = join(dir, ".output/public/assets");
      const ids = [...new Set(readdirSync(assets).flatMap((file) => readFileSync(join(assets, file), "utf8").match(/\b[0-9a-f]{64}\b/g) ?? []))];
      ids.push(...((await request(origin, "/act")).body.match(/[0-9a-f]{64}/g) ?? []).filter((id: string) => !ids.includes(id)));
      let action: string | undefined;
      let loader: string | undefined;
      for (const id of ids) {
        if ((await call(origin, `/_serverFn/${id}`, "POST", { origin, "sec-fetch-site": "same-origin" })).what === "ping") action = id;
        else if ((await call(origin, `/_serverFn/${id}`, "GET", { origin, "sec-fetch-site": "same-origin" })).what === "loader") loader = id;
      }
      assert.ok(action && loader, `found the action (${action}) and the data function (${loader}) among ${ids.length} ids`);
      // A proxy in front that rewrites the Host to the server's own (as nginx's default proxy_set_header Host
      // $proxy_host does), optionally adding X-Forwarded-Host with the public host.
      const target = new URL(origin);
      const proxies: Record<string, string> = {};
      const servers: import("node:http").Server[] = [];
      for (const kind of ["proxy", "proxy+xfh"] as const) {
        const server = createServer((incoming, outgoing) => {
          const headers = { ...incoming.headers, host: target.host, ...(kind === "proxy+xfh" ? { "x-forwarded-host": incoming.headers.host } : {}) };
          const upstream = forward({ host: target.hostname, port: target.port, path: incoming.url, method: incoming.method, headers }, (response) => {
            outgoing.writeHead(response.statusCode ?? 502, response.headers);
            response.pipe(outgoing);
          });
          incoming.pipe(upstream);
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        servers.push(server);
        proxies[kind] = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      }
      try {
        for (const row of rows(origin, proxies.proxy!)) {
          const base = row.via ? proxies[row.via]! : origin;
          const headers = { ...row.headers, ...(row.type ? { "content-type": row.type } : {}) };
          const { status, ran } = await call(base, `/_serverFn/${row.method === "POST" ? action : loader}`, row.method, headers, row.body);
          out.set(`${row.method} ${row.label}`, { status, ran });
        }
      } finally {
        for (const server of servers) server.close();
      }
    });
    return out;
  };
  const EVIL = "https://evil.example";
  const ALLOWED = "https://allowed.example";
  const sites = [undefined, "same-origin", "same-site", "cross-site", "none", "", "same-origin, same-origin", "same-origin-ish"];
  /** Every Origin kind by every Sec-Fetch-Site value by every Referer kind, both methods, plus encodings and the proxy rows. */
  const matrix = (origin: string, proxy: string): Row[] => {
    const rows: Row[] = [];
    const origins: [string, string | undefined][] = [["own", origin], ["foreign", EVIL], ["allowed host", ALLOWED], ["null", "null"], ["other scheme", origin.replace(/^http:/, "https:")], ["absent", undefined]];
    const referers: [string, string | undefined][] = [["absent", undefined], ["own", `${origin}/act`], ["foreign", `${EVIL}/x`], ["allowed host", `${ALLOWED}/x`]];
    for (const method of ["POST", "GET"] as const)
      for (const [originKind, originValue] of origins)
        for (const site of sites)
          for (const [refererKind, refererValue] of referers)
            rows.push({
              method,
              label: `Origin ${originKind}, Sec-Fetch-Site ${site === undefined ? "absent" : JSON.stringify(site)}, Referer ${refererKind}`,
              headers: { ...(originValue ? { origin: originValue } : {}), ...(site !== undefined ? { "sec-fetch-site": site } : {}), ...(refererValue ? { referer: refererValue } : {}) },
            });
    for (const method of ["POST", "GET"] as const) {
      rows.push({ method, label: "foreign Origin, url-encoded", headers: { origin: EVIL }, type: "application/x-www-form-urlencoded", body: "x=1" });
      rows.push({ method, label: "foreign Origin, JSON with the client's header", headers: { origin: EVIL, "x-tsr-serverfn": "true" }, type: "application/json", body: "{}" });
      for (const via of ["proxy", "proxy+xfh"] as const) {
        // A browser on the public origin: Origin is the proxy's, Sec-Fetch-Site same-origin.
        rows.push({ method, via, label: `${via}: public Origin, Sec-Fetch-Site same-origin (a current browser)`, headers: { origin: proxy, "sec-fetch-site": "same-origin" } });
        rows.push({ method, via, label: `${via}: public Origin, no fetch metadata (an older browser)`, headers: { origin: proxy } });
        rows.push({ method, via, label: `${via}: foreign Origin, Sec-Fetch-Site cross-site`, headers: { origin: EVIL, "sec-fetch-site": "cross-site" } });
        rows.push({ method, via, label: `${via}: foreign Origin, no fetch metadata`, headers: { origin: EVIL } });
      }
    }
    return rows;
  };
  await builtApp(files, async (dir) => {
    // The control: the same app built without the migration's Start entry, so Start adds its own middleware.
    const vite = join(dir, "vite.config.ts");
    const withEntry = readFileSync(vite, "utf8");
    assert.match(withEntry, /start: \{ entry: "start\/next-page-request" \}/);
    writeFileSync(vite, withEntry.replace(/,?\s*start: \{ entry: "start\/next-page-request" \}/, ""));
    assert.equal(viteBuild(dir).status, 0, "the control builds");
    const control = await answers(dir, matrix);
    writeFileSync(vite, withEntry);
    assert.equal(viteBuild(dir).status, 0);
    const migrated = await answers(dir, matrix);
    const differences: string[] = [];
    for (const [label, answer] of control) {
      const ours = migrated.get(label);
      if (ours?.status !== answer.status || ours.ran !== answer.ran) differences.push(`${label}: stock ${JSON.stringify(answer)}, migrated ${JSON.stringify(ours)}`);
      else console.log(`row ${label}: ${answer.status}${answer.ran ? " ran" : ""} (stock and migrated)`);
    }
    assert.deepEqual(differences, []);
    assert.ok(control.size >= 400, `${control.size} rows`);
    assert.ok([...control.values()].some((a) => a.ran) && [...control.values()].some((a) => !a.ran && a.status === 403), "the matrix has both outcomes");

    // src/start/allowed-origins.ts: only rows whose Origin is a listed host change; they also pass with
    // Sec-Fetch-Site cross-site or same-site, or none sent.
    // Written by hand into the app's own list, as a user does.
    const list = join(dir, "src/start/allowed-origins.ts");
    writeFileSync(list, readFileSync(list, "utf8").replace(/checkedOrigins\(\[/, `checkedOrigins([\n  "allowed.example",`));
    assert.equal(viteBuild(dir).status, 0);
    const listed = await answers(dir, matrix);
    const changed: string[] = [];
    for (const [label, answer] of control) {
      const ours = listed.get(label)!;
      const same = ours.status === answer.status && ours.ran === answer.ran;
      const listedRow = /Origin allowed host, /.test(label);
      const site = /Sec-Fetch-Site (absent|"[^"]*")/.exec(label)?.[1];
      // What the list adds: a listed Origin with cross-site, same-site or no metadata. What stock Start already
      // allows (same-origin metadata, which only the browser sets) stays allowed.
      const passes = answer.ran || (listedRow && (site === "absent" || site === '"cross-site"' || site === '"same-site"'));
      if (!listedRow) {
        if (!same) changed.push(`${label}: not a listed Origin, but stock ${JSON.stringify(answer)}, migrated ${JSON.stringify(ours)}`);
      } else {
        if (ours.ran !== passes) changed.push(`${label}: listed Origin, expected ${passes ? "to run" : "refused"}, got ${JSON.stringify(ours)}`);
        console.log(`allowlist row ${label}: ${ours.status}${ours.ran ? " ran" : ""}`);
      }
    }
    assert.deepEqual(changed, []);

    // An entry that could never match fails the build, named (the server loads the list lazily: checked only
    // there, it would fail every request instead).
    writeFileSync(list, readFileSync(list, "utf8").replace(/"allowed\.example",/, `"https://allowed.example",`));
    const bad = viteBuild(dir);
    assert.notEqual(bad.status, 0, "the build fails");
    assert.match(bad.log, /src\/start\/allowed-origins\.ts: entry 1 \("https:\/\/allowed\.example"\) has a scheme/);
  });
});

// December 16: the router matched paths case-insensitively and decoded escapes the proxy's matcher didn't, so
// /ADMIN, /%61dmin and /admin%20 rendered the /admin page that proxy.ts guards. Each row is a path sent as
// written, with Next.js 16.2's answer (measured on a built Next.js server) beside the migrated app's, which must
// be the same or stricter: never the protected content.
test("a path that differs from a protected route only by case or spelling never renders it", options, async () => {
  const PROTECTED = ["ADMIN-MARKER", "SETTINGS-MARKER", "GUARDED-LAYOUT-MARKER", "GUARDED-MARKER", "API-MARKER"];
  await builtApp(
    {
      "package.json": manifest("paths"),
      "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport function proxy(request: NextRequest) {\n  if (!request.cookies.get("session")) return NextResponse.redirect(new URL("/login", request.url));\n  return NextResponse.next();\n}\nexport const config = { matcher: ["/admin", "/admin/:path*", "/api/secret", "/api/secret/:path*"] };\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "home"),
      "app/login/page.tsx": text("Login", "LOGIN-PAGE"),
      "app/admin/page.tsx": text("Admin", "ADMIN-MARKER"),
      "app/admin/settings/page.tsx": text("Settings", "SETTINGS-MARKER"),
      "app/guarded/layout.tsx": `import { cookies } from "next/headers";\nimport { redirect } from "next/navigation";\nexport default async function Guarded({ children }: { children: React.ReactNode }) {\n  if (!(await cookies()).get("session")) redirect("/login");\n  return <section><p>GUARDED-LAYOUT-MARKER</p>{children}</section>;\n}\n`,
      "app/guarded/page.tsx": text("GuardedPage", "GUARDED-MARKER"),
      "app/api/secret/route.ts": `export function GET() { return new Response("API-MARKER"); }\n`,
    },
    async (dir) => {
      await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        const { request: send } = await import("node:http");
        const get = (path: string) =>
          new Promise<{ answer: string; body: string }>((done, fail) => {
            const { hostname, port } = new URL(origin);
            const req = send({ host: hostname, port, path, method: "GET", headers: { accept: "text/html" } }, (res) => {
              let body = "";
              res.setEncoding("utf8");
              res.on("data", (chunk: string) => (body += chunk));
              res.on("end", () => {
                const location = res.headers.location?.replace(origin, "");
                done({ answer: `${res.statusCode}${location ? ` ${location}` : ""}`, body });
              });
            });
            req.on("error", fail);
            req.end();
          });
        // [path as sent, Next.js 16.2's answer, the migrated app's answer]
        const rows: [string, string, string][] = [
          // proxy.ts guards /admin and /admin/:path*
          ["/admin", "307 /login", "307 /login"],
          ["/Admin", "404", "404"],
          ["/ADMIN", "404", "404"],
          ["/%61dmin", "307 /login", "308 /admin"],
          ["/%2561dmin", "404", "404"],
          ["/admin/", "308 /admin", "307 /login"],
          ["//admin", "308 /admin", "308 /admin"],
          ["/./admin", "307 /login", "400"],
          ["/admin/%2e%2e/admin", "307 /login", "400"],
          ["/admin.", "404", "404"],
          ["/%EF%BD%81dmin", "404", "404"],
          ["/admin;x=1", "404", "404"],
          ["/admin%00", "404", "404"],
          ["/admin%20", "404", "404"],
          ["/admin/settings", "307 /login", "307 /login"],
          ["/Admin/settings", "404", "404"],
          ["/ADMIN/SETTINGS", "404", "404"],
          ["/%61dmin/settings", "307 /login", "308 /admin/settings"],
          ["/admin/settings%20", "307 /login", "404"],
          ["/admin//settings", "308 /admin/settings", "307 /admin/settings"],
          ["/admin%2Fsettings", "307 /login", "404"],
          ["/admin\\settings", "308 /admin/settings", "400"],
          ["/admin%5Csettings", "404", "404"],
          // a layout that redirects without a session cookie
          ["/guarded", "307 /login", "307 /login"],
          ["/Guarded", "404", "404"],
          ["/GUARDED", "404", "404"],
          ["/%67uarded", "404", "308 /guarded"],
          ["/guarded%20", "404", "404"],
          // a route handler proxy.ts guards
          ["/api/secret", "307 /login", "307 /login"],
          ["/Api/secret", "404", "404"],
          ["/API/SECRET", "404", "404"],
          ["/%61pi/secret", "307 /login", "308 /api/secret"],
          ["/api/secret%20", "404", "404"],
          ["/api%2Fsecret", "307 /login", "404"],
          ["/api//secret", "308 /api/secret", "307 /api/secret"],
        ];
        for (const [path, next, ours] of rows) {
          const { answer, body } = await get(path);
          assert.deepEqual(
            { answer, leaked: PROTECTED.filter((marker) => body.includes(marker)) },
            { answer: ours, leaked: [] },
            `${path}: Next.js answers ${next}`,
          );
        }
        // An escaped spelling goes to the plain one, where the proxy runs.
        assert.equal((await get("/admin")).answer, "307 /login");
        assert.equal((await request(origin, "/admin", { headers: { cookie: "session=1" } })).status, 200, "with a session the page renders");
      });
    },
  );
});

// December 16: a URL that matched only a layout (app/vault/layout.tsx, no page) answered 404 with the layout's
// content in the HTML and in the page's data: the not-found rendered inside the layout, whose loader had run.
// Next.js renders its root not-found and never runs the layout. Next.js 16.2's answer is beside each row.
test("a URL that matches only a layout gets the root 404, and the layout never runs", options, async () => {
  const layout = (name: string, marker: string) =>
    `export default async function ${name}({ children }: { children: React.ReactNode }) {\n  const { appendFileSync } = await import("node:fs");\n  appendFileSync("layouts.log", "${marker}\\n");\n  return <section><p>${marker}</p>{children}</section>;\n}\n`;
  await builtApp(
    {
      "package.json": manifest("layout-only"),
      "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport function proxy(request: NextRequest) {\n  if (!request.cookies.get("session")) return NextResponse.redirect(new URL("/login", request.url));\n  return NextResponse.next();\n}\nexport const config = { matcher: ["/members/:path*"] };\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "home"),
      // No app/not-found.tsx: then TanStack's not-found would land in the deepest layout.
      "app/login/page.tsx": text("Login", "LOGIN-PAGE"),
      // A layout with no page, one with only loading.tsx, an optional catch-all (its URL is a page), a route
      // group, and a page under a proxy-guarded layout that calls notFound().
      "app/vault/layout.tsx": layout("VaultLayout", "VAULT-LAYOUT-MARKER"),
      "app/vault/a/page.tsx": text("VaultA", "VAULT-A-MARKER"),
      "app/only/layout.tsx": layout("OnlyLayout", "ONLY-LAYOUT-MARKER"),
      "app/only/loading.tsx": text("Loading", "loading"),
      "app/only/x/page.tsx": text("OnlyX", "ONLY-X-MARKER"),
      "app/docs/layout.tsx": layout("DocsLayout", "DOCS-LAYOUT-MARKER"),
      "app/docs/[[...slug]]/page.tsx": text("Docs", "DOCS-PAGE-MARKER"),
      "app/(shop)/layout.tsx": layout("ShopLayout", "SHOP-LAYOUT-MARKER"),
      "app/(shop)/cart/page.tsx": text("Cart", "CART-MARKER"),
      "app/members/layout.tsx": layout("MembersLayout", "MEMBERS-LAYOUT-MARKER"),
      "app/members/gone/page.tsx": `import { notFound } from "next/navigation";\nexport default function Gone() {\n  notFound();\n}\n`,
    },
    async (dir) => {
      const logFile = join(dir, "layouts.log");
      const ran = () => (existsSync(logFile) ? readFileSync(logFile, "utf8").split("\n").filter(Boolean) : []);
      await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        const markers = ["VAULT-LAYOUT-MARKER", "VAULT-A-MARKER", "ONLY-LAYOUT-MARKER", "ONLY-X-MARKER", "DOCS-LAYOUT-MARKER", "DOCS-PAGE-MARKER", "SHOP-LAYOUT-MARKER", "CART-MARKER", "MEMBERS-LAYOUT-MARKER", "ROOT-NOT-FOUND", "LOGIN-PAGE"];
        // [path, Next.js 16.2's answer, ours: status, the markers the body shows, the layouts that ran]
        const rows: [string, string, number, string[], string[]][] = [
          ["/vault", "404, root not-found", 404, [], []],
          ["/vault/", "308 /vault", 307, [], []],
          ["/VAULT", "404, root not-found", 404, [], []],
          ["/vault/a", "200", 200, ["VAULT-LAYOUT-MARKER", "VAULT-A-MARKER"], ["VAULT-LAYOUT-MARKER"]],
          ["/only", "404, root not-found", 404, [], []],
          ["/only/x", "200", 200, ["ONLY-LAYOUT-MARKER", "ONLY-X-MARKER"], ["ONLY-LAYOUT-MARKER"]],
          ["/docs", "200, the optional catch-all", 200, ["DOCS-LAYOUT-MARKER", "DOCS-PAGE-MARKER"], ["DOCS-LAYOUT-MARKER"]],
          ["/docs/a/b", "200", 200, ["DOCS-LAYOUT-MARKER", "DOCS-PAGE-MARKER"], ["DOCS-LAYOUT-MARKER"]],
          ["/cart", "200, through the group's layout", 200, ["SHOP-LAYOUT-MARKER", "CART-MARKER"], ["SHOP-LAYOUT-MARKER"]],
          ["/members", "307 /login (the proxy)", 307, [], []],
          ["/members/gone", "307 /login (the proxy)", 307, [], []],
        ];
        for (const [path, next, status, shown, layoutsRan] of rows) {
          const before = ran().length;
          const response = await request(origin, path, { headers: { accept: "text/html" } });
          assert.deepEqual(
            { status: response.status, shown: markers.filter((marker) => response.body.includes(marker)), ran: ran().slice(before) },
            { status, shown, ran: layoutsRan },
            `${path}: Next.js answers ${next}`,
          );
        }
        // With a session the proxy lets /members/gone through, and its notFound() answers 404.
        const gone = await request(origin, "/members/gone", { headers: { accept: "text/html", cookie: "session=1" } });
        assert.equal(gone.status, 404);
      });
    },
  );
});

// No value of next.config becomes the server functions' allow-list, wherever it sits or whatever its code does
// to the config (the list is its own module, src/start/allowed-origins.ts); and a CommonJS next.config with
// __dirname and require() builds and serves (it answered 500 to every request: __dirname isn't defined in the ES
// module app.config).
test("next.config's allowedOrigins in any placement leave the built server's allow-list empty, and a CommonJS config with __dirname serves", options, async () => {
  await builtApp(
    {
      "package.json": JSON.stringify({ name: "cjs-config", private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
      "next.config.js": [
        `const path = require("path");`,
        `const shared = { experimental: { serverActions: { allowedOrigins: ["allowed.example"] } } };`,
        `const config = {`,
        `  ...shared,`,
        `  allowedOrigins: ["allowed.example"],`,
        `  nextToStart: { allowedOrigins: ["allowed.example"] },`,
        `  serverActions: { allowedOrigins: ["allowed.example"] },`,
        `  experimental: { serverActions: { allowedOrigins: ["allowed.example"] } },`,
        `  env: { nextToStart: { allowedOrigins: ["allowed.example"] }, SITE_NAME: require("./site.json").name },`,
        `  outputFileTracingRoot: path.join(__dirname, ".."),`,
        `  async headers() {`,
        `    const extra = require("./headers.json");`,
        `    return [{ source: "/:path*", headers: [{ key: "x-extra", value: extra.value }] }];`,
        `  },`,
        `};`,
        // After the fact: Object.assign, an alias, and every key name the allow-list has had.
        `Object.assign(config, { allowedOrigins: ["allowed.example"], nextToStart: { allowedOrigins: ["allowed.example"] } });`,
        `const c = config;`,
        `c.nextToStart = { allowedOrigins: ["allowed.example"] };`,
        `c.publicOrigins = ["https://allowed.example"];`,
        `c.start = { serverFunctions: { allowedOrigins: ["allowed.example"] } };`,
        `c.experimental.serverActions.allowedOrigins.push("allowed.example");`,
        `if (process.env.ANALYZE === "true") require("@next/bundle-analyzer");`,
        `module.exports = config;`,
        ``,
      ].join("\n"),
      "site.json": `{ "name": "cjs site" }\n`,
      "headers.json": `{ "value": "from-json" }\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "CJS-HOME"),
      "app/act/actions.ts": `"use server";\nexport async function ping() {\n  const { appendFileSync } = await import("node:fs");\n  appendFileSync("actions.log", "ping\\n");\n}\n`,
      "app/act/button.tsx": `"use client";\nexport function Button({ act }: { act: () => Promise<void> }) {\n  return <button onClick={() => act()}>ping</button>;\n}\n`,
      "app/act/page.tsx": `import { ping } from "./actions";\nimport { Button } from "./button";\nexport default function Page() {\n  return <Button act={ping} />;\n}\n`,
    },
    async (dir) => {
      assert.equal(readFileSync(join(dir, "src/start/allowed-origins.ts"), "utf8"), STAND_IN_FILES["allowed-origins.ts"], "the list as the migration writes it: empty");
      assert.doesNotMatch(readFileSync(join(dir, "app.config.ts"), "utf8").replace(/^\/\/.*$/gm, ""), /\b__dirname\b/);
      // outputFileTracingRoot is the directory Next.js gave it, as Vite loads app.config.
      const probe = spawnSync(process.execPath, ["--input-type=module", "-e", `const { loadConfigFromFile } = await import(${JSON.stringify(pathToFileURL(join(dir, "node_modules/vite/dist/node/index.js")).href)}); const r = await loadConfigFromFile({ command: "build", mode: "production" }, ${JSON.stringify(join(dir, "app.config.ts"))}, ${JSON.stringify(dir)}); console.log(JSON.stringify(r.config));`], { cwd: dir, encoding: "utf8" });
      const loaded = JSON.parse(probe.stdout.trim().split("\n").at(-1)!) as { outputFileTracingRoot: string; env: Record<string, string> };
      assert.equal(realpathSync(loaded.outputFileTracingRoot), realpathSync(join(dir, "..")));
      assert.equal(loaded.env.SITE_NAME, "cjs site");
      const logFile = join(dir, "actions.log");
      const ran = () => (existsSync(logFile) ? readFileSync(logFile, "utf8").split("\n").filter(Boolean).length : 0);
      await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        const home = await request(origin, "/");
        assert.equal(home.status, 200);
        assert.match(home.body, /CJS-HOME/);
        assert.equal(home.headers["x-extra"], "from-json", "headers() ran its require()");
        const page = (await request(origin, "/act")).body;
        const assets = join(dir, ".output/public/assets");
        const ids = [...new Set([...readdirSync(assets).flatMap((file) => readFileSync(join(assets, file), "utf8").match(/\b[0-9a-f]{64}\b/g) ?? []), ...(page.match(/[0-9a-f]{64}/g) ?? [])])];
        const post = async (id: string, headers: Record<string, string>) => {
          const before = ran();
          const response = await fetch(`${origin}/_serverFn/${id}`, { method: "POST", headers: { "x-next-to-start-page": "/act", ...headers }, body: new FormData(), redirect: "manual" });
          await response.text();
          await new Promise((resolve) => setTimeout(resolve, 60));
          return { status: response.status, ran: ran() > before };
        };
        let action: string | undefined;
        for (const id of ids) if ((await post(id, { origin, "sec-fetch-site": "same-origin" })).ran) action = id;
        assert.ok(action, "the action runs same-origin");
        // The host next.config listed everywhere isn't allowed: the allow-list is empty.
        for (const site of ["cross-site", "same-site"]) assert.deepEqual(await post(action!, { origin: "https://allowed.example", "sec-fetch-site": site }), { status: 403, ran: false }, site);
        assert.deepEqual(await post(action!, { origin: "https://allowed.example" }), { status: 403, ran: false }, "no metadata");
      });
    },
  );
});

// December 16: with basePath, proxy.ts protected nothing: its matcher was tested against the path with the
// basePath (Next.js puts the basePath in front of the matcher), and nextUrl.pathname kept it (`/base/admin/`
// where Next.js gives `/admin/`), so a proxy checking the path in code let everything through. And a path spelled
// with lowercase hex (`/%c3%bcber`) rendered `/über` while proxy.ts read another string. The proxy here needs both:
// its matcher must match and its own check of nextUrl.pathname must too. Next.js 16.2's answer beside each row.
test("with basePath and trailingSlash, proxy.ts's matcher and its own nextUrl.pathname check protect pages, and every spelling reaches the proxy as one string", options, async () => {
  const PROTECTED = ["ADMIN-MARKER", "SETTINGS-MARKER", "API-MARKER", "UBER-MARKER"];
  await builtApp(
    {
      "package.json": manifest("base-paths"),
      "next.config.ts": `const nextConfig = { basePath: "/base", trailingSlash: true };\nexport default nextConfig;\n`,
      "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nconst guarded = ["/admin", "/api/secret", "/%C3%BCber"];\nexport function proxy(request: NextRequest) {\n  const path = request.nextUrl.pathname;\n  if (guarded.some((p) => path === p || path.startsWith(p + "/")) && !request.cookies.get("session")) {\n    const url = request.nextUrl.clone();\n    url.pathname = "/login/";\n    return NextResponse.redirect(url);\n  }\n  return NextResponse.next();\n}\nexport const config = { matcher: ["/admin/:path*", "/api/secret/:path*", "/über/:path*"] };\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "home"),
      "app/login/page.tsx": text("Login", "LOGIN-PAGE"),
      "app/admin/page.tsx": text("Admin", "ADMIN-MARKER"),
      "app/admin/settings/page.tsx": text("Settings", "SETTINGS-MARKER"),
      "app/über/page.tsx": text("Uber", "UBER-MARKER"),
      "app/api/secret/route.ts": `export function GET() { return new Response("API-MARKER"); }\n`,
    },
    async (dir) => {
      await withBuiltServer(dir, { framework: "start", ready: "/base/" }, async (origin: string) => {
        const { request: send } = await import("node:http");
        const get = (path: string, cookie?: string) =>
          new Promise<{ answer: string; body: string }>((done, fail) => {
            const { hostname, port } = new URL(origin);
            const req = send({ host: hostname, port, path, method: "GET", headers: { accept: "text/html", ...(cookie ? { cookie } : {}) } }, (res) => {
              let body = "";
              res.setEncoding("utf8");
              res.on("data", (chunk: string) => (body += chunk));
              res.on("end", () => done({ answer: `${res.statusCode}${res.headers.location ? ` ${res.headers.location.replace(origin, "")}` : ""}`, body }));
            });
            req.on("error", fail);
            req.end();
          });
        // [path as sent, Next.js 16.2's answer, the migrated app's answer]
        const rows: [string, string, string][] = [
          ["/base/admin/", "307 /base/login/", "307 /base/login/"],
          ["/base/admin", "308 /base/admin/", "308 /base/admin/"],
          ["/base/admin/settings/", "307 /base/login/", "307 /base/login/"],
          ["/base/api/secret/", "307 /base/login/", "307 /base/login/"],
          ["/base/%C3%BCber/", "307 /base/login/", "307 /base/login/"],
          ["/base/%c3%bcber/", "404", "308 /base/%C3%BCber/"],
          ["/base/%C3%9Cber/", "404", "404"],
          ["/base/ADMIN/", "404", "404"],
          ["/base/%61dmin/", "404", "308 /base/admin/"],
          ["/base/admin%2Fsettings/", "404", "404"],
          ["/admin/", "404", "404"],
          ["/BASE/admin/", "404", "404"],
          ["/base//admin/", "308 /base/admin/", "307 /base/admin/"],
          ["/base/./admin/", "307 /base/login/", "400"],
        ];
        for (const [path, next, ours] of rows) {
          const { answer, body } = await get(path);
          assert.deepEqual({ answer, leaked: PROTECTED.filter((marker) => body.includes(marker)) }, { answer: ours, leaked: [] }, `${path}: Next.js answers ${next}`);
        }
        // Where a 308 goes, the proxy answers: the one spelling reaches it.
        for (const target of ["/base/%C3%BCber/", "/base/admin/"]) assert.equal((await get(target)).answer, "307 /base/login/", target);
        // Signed in, the pages render.
        for (const [path, marker] of [["/base/admin/", "ADMIN-MARKER"], ["/base/%C3%BCber/", "UBER-MARKER"]] as const)
          assert.match((await get(path, "session=1")).body, new RegExp(marker), path);
      });
    },
  );
});

// Carried next.config shapes the reviews found: each builds and serves its home page from the checkout and from a
// copy of .output in another directory, with the value its headers() computes, or fails the build loudly after a
// migration flag. A config problem must show at migration or build, never as a 500 on every request.
test("carried next.config shapes (own require, own createRequire, top-level requires, require in inner scopes, a taken helper name, top-level await, __dirname, local require and import()) build and serve", options, async () => {
  const headersFrom = (expr: string) => `  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "x-cfg", value: String(${expr}) }] }];\n  },\n`;
  const fixtures: [string, boolean, Record<string, string>, (dir: string, copy: string) => [string, string]][] = [
    ["own require function", true, { "next.config.js": `function require(name) { return { name }; }\nmodule.exports = {\n${headersFrom('require("x").name')}};\n` }, () => ["x", "x"]],
    ["own createRequire", false, { "next.config.mjs": `import { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);\nconst site = require("./site.json");\nexport default {\n${headersFrom("site.name")}};\n`, "site.json": `{ "name": "own" }\n` }, () => ["own", "own"]],
    ["top-level require of a local .js and a .json", true, { "next.config.js": `const helper = require("./helper.js");\nconst site = require("./site.json");\nmodule.exports = {\n${headersFrom('helper.greet() + "/" + site.name')}};\n`, "helper.js": `module.exports = { greet: () => "hi" };\n`, "site.json": `{ "name": "json" }\n` }, () => ["hi/json", "hi/json"]],
    ["top-level await, .mjs without type module", true, { "next.config.mjs": `const value = await Promise.resolve("awaited");\nexport default {\n${headersFrom("value")}};\n` }, () => ["awaited", "awaited"]],
    // __dirname: headers() runs when the app builds, as under next build, so it's the app's directory, from the
    // checkout and from a copy of .output alike.
    ["__dirname in headers()", true, { "next.config.js": `const path = require("path");\nmodule.exports = {\n${headersFrom("path.basename(__dirname)")}};\n` }, (dir) => [dir.split("/").pop() ?? "", dir.split("/").pop() ?? ""]],
    // require resolved per reference: an inner binding shadows only its scope; a module-scope one is the config's own.
    ["a parameter named require beside a free one", true, { "next.config.js": `const data = require("./data.json");\nfunction helper(require) { return require("b"); }\nmodule.exports = {\n${headersFrom('data.a + helper((n) => n)')}};\n`, "data.json": `{ "a": "a" }\n` }, () => ["ab", "ab"]],
    ["a catch (require) beside a free one", true, { "next.config.js": `let data;\ntry { data = require("./data.json"); } catch (require) { data = { a: "caught" }; }\nmodule.exports = {\n${headersFrom("data.a")}};\n`, "data.json": `{ "a": "free" }\n` }, () => ["free", "free"]],
    ["a block's const require beside a free one", true, { "next.config.js": `let inner;\n{\n  const require = () => "block";\n  inner = require("x");\n}\nconst data = require("./data.json");\nmodule.exports = {\n${headersFrom('inner + "/" + data.a')}};\n`, "data.json": `{ "a": "free" }\n` }, () => ["block/free", "block/free"]],
    ["a hoisted var require in a block", true, { "next.config.js": `{\n  var require = (name) => "own-" + name;\n}\nmodule.exports = {\n${headersFrom('require("x")')}};\n` }, () => ["own-x", "own-x"]],
    // Default values read require; destructuring can bind it (the review's shapes, 200 on Next.js 16.2 on Linux).
    ["require as a default parameter value", true, { "next.config.js": `function load(name, r = require) { return r(name); }\nmodule.exports = {\n${headersFrom('load("./data.json").a')}};\n`, "data.json": `{ "a": "default" }\n` }, () => ["default", "default"]],
    ["require free inside a default parameter, beside the body's var", true, { "next.config.js": `function load(data = require("./data.json")) { var require = null; return data; }\nmodule.exports = {\n${headersFrom("load().a")}};\n`, "data.json": `{ "a": "in-default" }\n` }, () => ["in-default", "in-default"]],
    ["a destructured own require", true, { "next.config.js": `const { require } = { require: (name) => ({ a: "own-" + name }) };\nmodule.exports = {\n${headersFrom('require("x").a')}};\n` }, () => ["own-x", "own-x"]],
    ["require destructured from a createRequire result", false, { "next.config.mjs": `import { createRequire } from "node:module";\nconst { require, resolved } = { require: createRequire(import.meta.url), resolved: true };\nconst site = require("./site.json");\nexport default {\n${headersFrom('site.name + "/" + resolved')}};\n`, "site.json": `{ "name": "destructured" }\n` }, () => ["destructured/true", "destructured/true"]],
    ["a module-scope for (var require of …)", true, { "next.config.js": `for (var require of [(name) => ({ a: "loop-" + name })]) {}\nmodule.exports = {\n${headersFrom('require("x").a')}};\n` }, () => ["loop-x", "loop-x"]],
    ["a for (const { require } of …) beside a free one", true, { "next.config.js": `let picked = "";\nfor (const { require } of [{ require: (n) => "inner-" + n }]) picked = require("y");\nconst data = require("./data.json");\nmodule.exports = {\n${headersFrom('picked + "/" + data.a')}};\n`, "data.json": `{ "a": "free" }\n` }, () => ["inner-y/free", "inner-y/free"]],
    // Next.js starts headers(), redirects() and rewrites() together: one may wait on another. A null phase is empty.
    ["headers() waiting on rewrites(), and a null fallback", true, { "next.config.js": `let release;\nconst ready = new Promise((resolve) => (release = resolve));\nmodule.exports = {\n  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "x-cfg", value: await ready }] }];\n  },\n  async rewrites() {\n    release("coordinated");\n    return { beforeFiles: [], afterFiles: [], fallback: null };\n  },\n};\n` }, () => ["coordinated", "coordinated"]],
    ["the helper's name taken", true, { "next.config.js": `const __nextToStartCreateRequire = "taken";\nconst data = require("./data.json");\nmodule.exports = {\n${headersFrom('__nextToStartCreateRequire + "/" + data.a')}};\n`, "data.json": `{ "a": "free" }\n` }, () => ["taken/free", "taken/free"]],
    ["local require() and import()", true, { "next.config.js": `const a = require("./from-require");\nmodule.exports = async () => ({ ...(await import("./from-import.mjs")).default, reactStrictMode: a.strict,\n${headersFrom("a.label")}});\n`, "from-require.js": `module.exports = { strict: true, label: "required" };\n`, "from-import.mjs": `export default { serverActions: { allowedOrigins: ["x.example"] } };\n` }, () => ["required", "required"]],
  ];
  for (const [label, commonJs, files, expected] of fixtures) {
    await builtApp(
      {
        "package.json": JSON.stringify({ name: "cfg", private: true, ...(commonJs ? {} : { type: "module" }), scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
        "app/layout.tsx": documentLayout,
        "app/page.tsx": text("Home", "CFG-HOME"),
        ...files,
      },
      async (dir) => {
        const copy = mkdtempSync(join(tmpdir(), "cfg-output-"));
        try {
          cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
          const [fromCheckout, fromCopy] = expected(dir, copy);
          for (const [where, root, value] of [["checkout", dir, fromCheckout], ["isolated .output", copy, fromCopy]] as const)
            await withBuiltServer(root, { framework: "start" }, async (origin: string) => {
              const home = await request(origin, "/");
              assert.deepEqual([home.status, /CFG-HOME/.test(home.body), home.headers["x-cfg"]], [200, true, value], `${label}, ${where}`);
            });
        } finally {
          rmSync(copy, { recursive: true, force: true });
        }
      },
    );
  }
  // A require() of a package with only an ES module entry: flagged at migration, and the build fails, loudly.
  const root = mkdtempSync(join(tmpdir(), "cfg-esm-only-"));
  try {
    const files: Record<string, string> = {
      "package.json": JSON.stringify({ name: "cfg", private: true, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", "esm-only-fixture": "file:./esm-only-fixture" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "CFG-HOME"),
      "next.config.js": `const { label } = require("esm-only-fixture");\nmodule.exports = {\n${headersFrom("label")}};\n`,
      "esm-only-fixture/package.json": JSON.stringify({ name: "esm-only-fixture", version: "1.0.0", type: "module", exports: { ".": { import: "./index.js" } } }),
      "esm-only-fixture/index.js": `export const label = "esm";\n`,
    };
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), body);
    }
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    migrateFixture(root);
    const build = viteBuild(root);
    assert.notEqual(build.status, 0, "the build fails");
    assert.match(build.log, /esm-only-fixture/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// next.config's headers(), redirects() and rewrites() run once, when the app builds, as under `next build` (measured
// on Next.js 16.2: its routes manifest holds their results and `next start` never calls them). A lazy require() Node
// can't load fails the build, naming the function, where it used to build and answer 500 on every request; a file
// read through __dirname gives its build-time content from the checkout, an isolated .output and another working
// directory, even after the file changes; a counter in headers() is read once.
test("next.config's headers(), redirects() and rewrites() are evaluated once when the app builds, as Next.js does", options, async () => {
  const headersOf = (expr: string) => `  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "x-cfg", value: String(${expr}) }] }];\n  },\n`;
  const base = (name: string, extra: Record<string, string> = {}, deps: Record<string, string> = {}) => ({
    "package.json": JSON.stringify({ name, private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", ...deps }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home", "CFG-HOME"),
    ...extra,
  });
  // A config that fails under next build fails this build too, naming the function and Node's error.
  for (const [label, files, error] of [
    ["a lazy require of an ES module with top-level await", { "next.config.js": `module.exports = {\n${headersOf('require("./data/async.mjs").value')}};\n`, "data/async.mjs": `export const value = await Promise.resolve("async-esm");\n` }, /next\.config's headers\(\) failed when the app builds: .*(?:top-level await|ERR_REQUIRE_ASYNC_MODULE)/],
    ["a lazy require of an import-only package", { "next.config.js": `module.exports = {\n${headersOf('require("import-only").value')}};\n`, "import-only/package.json": JSON.stringify({ name: "import-only", version: "1.0.0", type: "module", exports: { ".": { import: "./index.js" } } }), "import-only/index.js": `export const value = "import-only";\n` }, /next\.config's headers\(\) failed when the app builds: .*(?:exports|ERR_PACKAGE_PATH_NOT_EXPORTED)/],
    // The baked rules are the server's: a client module that imports them fails the build, naming itself.
    ["a client module importing the baked config", { "next.config.js": `module.exports = {\n${headersOf('"x"')}};\n`, "app/leak.tsx": `"use client";\nimport config from "virtual:next-to-start/config";\nexport function Leak() { return <p>{JSON.stringify(config)}</p>; }\n`, "app/page.tsx": `import { Leak } from "./leak";\nexport default function Page() { return <Leak />; }\n` }, /virtual:next-to-start\/config holds next\.config's evaluated headers\(\), redirects\(\) and rewrites\(\), which are server-only, but \S*app\/leak\.tsx imports it in the browser's bundle/],
    // module's other spellings (flagged at migration): app.config.ts has no CommonJS module, so the build fails, loudly.
    ["module[\"require\"]", { "next.config.js": `const data = module["require"]("./data.json");\nmodule.exports = {\n${headersOf("data.a")}};\n`, "data.json": `{ "a": "bracket" }\n` }, /module is not defined/],
    // A source pattern Next.js can't parse fails its build; it fails this one too, named.
    // (the review's bad-route-source fixture, which next build refuses.)
    ["a header source that doesn't parse", { "next.config.js": `module.exports = {\n  async headers() {\n    return [{\n      source: "/unfinished(",\n      headers: [{ key: "x-extra", value: "bad-source" }],\n    }];\n  },\n};\n` }, /next\.config's headers\(\) rule 0: `source` parse failed \(Unbalanced pattern at 11\)/],
    // A rule Next.js refuses fails the build, named by function, index and field.
    ["a header value that isn't a string", { "next.config.js": `module.exports = {\n  async headers() {\n    return [{ source: "/", headers: [{ key: "x-n", value: 1 }] }];\n  },\n};\n` }, /next\.config's headers\(\) rule 0: `headers\[0\]`\.value must be a string \(got a number\)/],
  ] as const) {
    const root = mkdtempSync(join(tmpdir(), "bake-fail-"));
    try {
      const deps: Record<string, string> = "import-only/package.json" in files ? { "import-only": "file:./import-only" } : {};
      for (const [path, body] of Object.entries(base("bake-fail", files as Record<string, string>, deps))) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), body);
      }
      run(root, "npm", ["install", "--no-audit", "--no-fund"]);
      migrateFixture(root);
      const build = viteBuild(root);
      assert.notEqual(build.status, 0, `${label}: the build fails`);
      assert.match(build.log, error, label);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  // Build-time values, wherever and whenever the server runs.
  await builtApp(
    base("bake-ok", {
      "next.config.js": `const { readFileSync } = require("node:fs");\nconst path = require("node:path");\nlet calls = 0;\nmodule.exports = {\n  async headers() {\n    calls += 1;\n    return [{ source: "/:path*", headers: [{ key: "x-cfg", value: readFileSync(path.join(__dirname, "data.txt"), "utf8").trim() }, { key: "x-calls", value: String(calls) }, { key: "x-this", value: String(this.reactStrictMode) }, { key: "x-secret", value: "HEADER-MARKER-" + "c0ffee" }] }];\n  },\n  async redirects() {\n    return [{ source: "/old", destination: "/", permanent: false }];\n  },\n  async rewrites() {\n    return [{ source: "/hidden", destination: "/?via=REWRITE-MARKER-" + "c0ffee" }];\n  },\n  reactStrictMode: true,\n};\n`,
      "data.txt": "build-time\n",
    }),
    async (dir) => {
      writeFileSync(join(dir, "data.txt"), "changed-after-build\n");
      const copy = mkdtempSync(join(tmpdir(), "bake-output-"));
      try {
        cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
        for (const [where, root, cwd] of [["checkout", dir, dir], ["isolated .output", copy, copy], ["another working directory", dir, tmpdir()]] as const)
          await withBuiltServer(root, { framework: "start", cwd }, async (origin: string) => {
            for (let i = 0; i < 3; i++) {
              const home = await request(origin, "/");
              assert.deepEqual([home.status, home.headers["x-cfg"], home.headers["x-calls"], home.headers["x-this"]], [200, "build-time", "1", "true"], `${where}, request ${i + 1}`);
            }
            // Called on the config (`this`), as Next.js calls it; the rewrite is baked too.
            assert.equal((await request(origin, "/hidden")).status, 200, `${where}: the baked rewrite`);
            const old = await request(origin, "/old");
            assert.equal(old.status, 307, `${where}: the baked redirect`);
          });
      } finally {
        rmSync(copy, { recursive: true, force: true });
      }
      // vite dev evaluates them when the dev server starts, as next dev does: the file as it is then, read once.
      await withBuiltServer(dir, { framework: "dev" }, async (origin: string) => {
        for (let i = 0; i < 3; i++) {
          const home = await request(origin, "/");
          assert.deepEqual([home.status, home.headers["x-cfg"], home.headers["x-calls"]], [200, "changed-after-build", "1"], `dev, request ${i + 1}`);
        }
      });
      // No config code runs in the built server: its bundle doesn't read data.txt.
      const bundle = filesUnder(join(dir, ".output/server")).filter((file) => /\.m?js$/.test(file)).map((file) => readFileSync(file, "utf8")).join("\n");
      assert.doesNotMatch(bundle, /data\.txt/, "the server bundle doesn't carry next.config's code");
      // The baked rules never reach the browser: no client file carries a header value or a rewrite destination.
      const client = filesUnder(join(dir, ".output/public")).filter((file) => /\.(?:m?js|css|html|json|map)$/.test(file));
      assert.ok(client.some((file) => /\.m?js$/.test(file)), "client chunks were built");
      for (const file of client) {
        const text = readFileSync(file, "utf8");
        assert.doesNotMatch(text, /HEADER-MARKER-c0ffee|REWRITE-MARKER-c0ffee/, file);
      }
    },
  );
});

// A config function with a branch on PHASE_PRODUCTION_SERVER (flagged at migration): measured on Next.js 16.2 first
// (next build, then next start, which loads the config again with that phase), then the migrated app. The headers
// each serves say which phase's headers() result the server uses, and whether the server branch ran for other options.
test("a next.config branch on PHASE_PRODUCTION_SERVER: Next.js's next start against the migrated app", options, async () => {
  const root = mkdtempSync(join(tmpdir(), "phase-branch-"));
  try {
    const files: Record<string, string> = {
      "package.json": JSON.stringify({ name: "phase-branch", private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
      "app/layout.tsx": documentLayout,
      "app/page.tsx": `export default function Page() { return <p id="v">PHASE-${"{"}process.env.CONFIG_PHASE}</p>; }\n`,
      "next.config.js": `const { appendFileSync } = require("node:fs");\nconst { PHASE_PRODUCTION_SERVER } = require("next/constants");\nmodule.exports = (phase) => {\n  appendFileSync(require("node:path").join(__dirname, "phases.log"), phase + "\\n");\n  const server = phase === PHASE_PRODUCTION_SERVER;\n  return {\n    env: { CONFIG_PHASE: server ? "server" : "build" },\n    async headers() {\n      return [{ source: "/", headers: [{ key: "x-phase", value: phase }, { key: "x-server-branch", value: String(server) }] }];\n    },\n  };\n};\n`,
    };
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), body);
    }
    const phases = () => (existsSync(join(root, "phases.log")) ? readFileSync(join(root, "phases.log"), "utf8").trim().split("\n") : []);
    buildNext(root);
    const measure = async (framework: string) => {
      let seen: unknown[] = [];
      await withBuiltServer(root, { framework }, async (origin: string) => {
        const home = await request(origin, "/");
        seen = [home.status, home.headers["x-phase"], home.headers["x-server-branch"], /PHASE-(\w+)/.exec(home.body)?.[1]];
      });
      return seen;
    };
    const before = phases().length;
    const next = await measure("next");
    const nextPhases = phases().slice(before);
    process.stderr.write(`phase branch, next start: ${JSON.stringify(next)}, config loaded with ${JSON.stringify(nextPhases)}\n`);
    rmSync(join(root, ".next"), { recursive: true, force: true });
    rmSync(join(root, "phases.log"), { force: true });
    migrateFixture(root);
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    const build = viteBuild(root);
    assert.equal(build.status, 0, build.log);
    const start = await measure("start");
    process.stderr.write(`phase branch, migrated: ${JSON.stringify(start)}\n`);
    // Next.js serves the build's headers() and env from next start too (they're in its build output); the
    // migrated app serves the same. The flag covers what next start's own load of the config would change.
    assert.deepEqual(start, [200, "phase-production-build", "false", "build"], "the migrated app: the build phase's result");
    assert.deepEqual(next, start, "the same as next start");
    assert.ok(nextPhases.includes("phase-production-server"), `next start loads the config with the server phase: ${nextPhases.join(", ")}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/** Every file under `dir`. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)]));
}

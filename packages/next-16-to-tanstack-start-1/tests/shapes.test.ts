// App shapes real Next.js apps have: where the app is, how its routes nest, its config file. Each
// run must give output that makes sense or flag what it leaves.
import { test } from "node:test";
import assert from "node:assert/strict";

import { LAYOUT, PAGE, manifest, migrate, outputOf } from "./harness.ts";

const page = (name: string) => `export default function ${name}() {\n  return <p>${name}</p>;\n}\n`;

test("a segment's loading, error and not-found apply to the pages below it, as in Next.js", async () => {
  const out = await migrate({
    "app/loading.tsx": `export default function Loading() {\n  return <p>Loading</p>;\n}\n`,
    "app/error.tsx": `"use client";\nexport default function Error({ error }: { error: Error }) {\n  return <p>{error.message}</p>;\n}\n`,
    "app/blog/error.tsx": `"use client";\nexport default function BlogError() {\n  return <p>Blog error</p>;\n}\n`,
    "app/blog/not-found.tsx": `export default function BlogNotFound() {\n  return <p>No post</p>;\n}\n`,
    "app/blog/page.tsx": page("Blog"),
    "app/blog/[slug]/page.tsx": page("Post"),
    "app/blog/[slug]/loading.tsx": `export default function PostLoading() {\n  return <p>Loading post</p>;\n}\n`,
    "app/about/page.tsx": page("About"),
  });
  const post = out["src/routes/blog/$slug/index.tsx"]!;
  assert.match(post, /import Pending from "\.\.\/\.\.\/\.\.\/\.\.\/app\/blog\/\[slug\]\/loading";/);
  assert.match(post, /import RouteError from "\.\.\/\.\.\/\.\.\/\.\.\/app\/blog\/error";/);
  assert.match(post, /import NotFound from "\.\.\/\.\.\/\.\.\/\.\.\/app\/blog\/not-found";/);
  assert.match(post, /notFoundComponent: NotFound,/);
  const blog = out["src/routes/blog/index.tsx"]!;
  assert.match(blog, /import Pending from "\.\.\/\.\.\/\.\.\/app\/loading";/);
  assert.match(blog, /import NotFound from "\.\.\/\.\.\/\.\.\/app\/blog\/not-found";/);
  const about = out["src/routes/about/index.tsx"]!;
  assert.match(about, /import RouteError from "\.\.\/\.\.\/\.\.\/app\/error";/);
  // The root's not-found is the root route's, not each page's.
  assert.doesNotMatch(about, /notFoundComponent/);
});

test("a layout's URL no page serves is the root 404, as in Next.js, through an index route that throws the root's notFound()", async () => {
  const out = await migrate({
    "app/[team]/(dashboard)/layout.tsx": `export default function Dash({ children }: { children: React.ReactNode }) {\n  return <section>{children}</section>;\n}\n`,
    "app/[team]/(dashboard)/settings/page.tsx": page("Settings"),
    "app/admin/layout.tsx": `export default function Admin({ children }: { children: React.ReactNode }) {\n  return <div>{children}</div>;\n}\n`,
    "app/admin/page.tsx": page("Admin"),
  });
  assert.equal(
    out["src/routes/$team/_dashboard/index.tsx"],
    `import { createFileRoute } from "@tanstack/react-router";\nimport { noPageNotFound } from "../../../start/no-page";\n\nexport const Route = createFileRoute("/$team/_dashboard/")({\n  // Next.js had no page here, only layout.tsx, so the URL was its root 404, without the layouts.\n  beforeLoad: ({ matches }) => {\n    noPageNotFound(matches);\n  },\n  // Not a page: the server's checks (src/start/next/request.ts) don't take this URL as one.\n  staticData: { nextToStartNoPage: true },\n});\n`,
  );
  // A layout whose URL has a page gets no such route.
  assert.equal(out["src/routes/admin/index.tsx"]?.includes("noPageNotFound"), false);
});

// A layout guard runs only when the URL's deepest match is marked a page (src/start/no-page.ts fails
// closed). So every route file that renders a page module, whatever kind of route the migration
// wrote it as, carries the mark, and no other route file does.
test("every route that renders a page carries staticData.nextToStartPage, and only those", async () => {
  const out = await migrate({
    "app/page.tsx": page("Home"),
    "app/about/page.tsx": page("About"),
    "app/(group)/grouped/page.tsx": page("Grouped"),
    "app/blog/[slug]/page.tsx": page("Post"),
    "app/shop/[...path]/page.tsx": page("Shop"),
    "app/docs/[[...slug]]/page.tsx": page("Docs"),
    "app/client/page.tsx": `"use client";\nexport default function Client() { return <p>client</p>; }\n`,
    "app/area/layout.tsx": `import { notFound } from "next/navigation";\nexport default async function Area({ children }) { if (await Promise.resolve(false)) notFound(); return <section>{children}</section>; }`,
    "app/area/leaf/page.tsx": page("Leaf"),
    "app/api/items/route.ts": `export async function GET() { return Response.json([]); }\n`,
  });
  const routes = Object.entries(out).filter(([file, text]) => file.startsWith("src/routes/") && text !== undefined && text !== null);
  const pages = routes.filter(([, text]) => /from "[^"]*\/app\/[^"]*\/?page"/.test(String(text)));
  assert.ok(pages.length >= 8, `found ${pages.length} page routes`);
  for (const [file, text] of pages) assert.match(String(text), /nextToStartPage: (true|"splat")/, file);
  for (const [file, text] of routes.filter((route) => !pages.includes(route)))
    assert.doesNotMatch(String(text), /nextToStartPage/, file);
});

// Every layout route, guarded or not, server or client, checks the rule before it loads: an
// unmatched URL below a layout that carries its ancestor's not-found ran that layout's loader.
test("every layout route starts its beforeLoad with noPageNotFound", async () => {
  const out = await migrate({
    "app/plain/layout.tsx": `export default function Plain({ children }) { return <section>{children}</section>; }`,
    "app/plain/not-found.tsx": page("PlainMissing"),
    "app/plain/inner/layout.tsx": `export default async function Inner({ children }) { return <div>{children}</div>; }`,
    "app/plain/inner/leaf/page.tsx": page("Leaf"),
    "app/client/layout.tsx": `"use client";\nexport default function Client({ children }) { return <div>{children}</div>; }`,
    "app/client/leaf/page.tsx": page("ClientLeaf"),
    "app/guarded/layout.tsx": `import { notFound } from "next/navigation";\nexport default async function Guarded({ children }) { if (await Promise.resolve(false)) notFound(); return <section>{children}</section>; }`,
    "app/guarded/leaf/page.tsx": page("GuardedLeaf"),
  });
  const layouts = Object.entries(out).filter(([file, text]) => file.startsWith("src/routes/") && /from "[^"]*\/app\/[^"]*\/?layout"/.test(String(text ?? "")) && !file.endsWith("__root.tsx"));
  assert.equal(layouts.length, 4, layouts.map(([file]) => file).join(", "));
  for (const [file, text] of layouts) assert.match(String(text), /beforeLoad: \(\{ [^}]*matches \}\) => \{\n\s+noPageNotFound\(matches\);/, file);
});

// Built and served (built-apps.test.ts, layout not-found): Next.js answers /guarded/section with
// its root 404 and runs nothing of the layout; the guard ran, with its metadata, before this rule.
test("a guarded layout applies the no-page rule before its guard runs, so its own URL is the root 404", async () => {
  const out = await migrate({
    "app/guarded/layout.tsx": `export default function Guarded({ children }) { return <section>{children}</section>; }`,
    "app/guarded/not-found.tsx": page("GuardedMissing"),
    "app/guarded/mid/layout.tsx": `export default function Mid({ children }) { return <div>{children}</div>; }`,
    "app/guarded/mid/section/layout.tsx": `import { notFound } from "next/navigation";\nexport async function generateMetadata() { return { title: "Section" }; }\nexport default async function Section({ children }) { if (await Promise.resolve(true)) notFound(); return children; }`,
    "app/guarded/mid/section/leaf/page.tsx": page("Leaf"),
  });
  const section = out["src/routes/guarded/mid/section/route.tsx"] ?? "";
  assert.match(section, /beforeLoad: \(\{ params, matches \}\) => \{\n\s+noPageNotFound\(matches\);\n\s+return guardLayout\(/);
  assert.match(out["src/routes/guarded/mid/section/index.tsx"] ?? "", /beforeLoad: \(\{ matches \}\) => \{\n\s+noPageNotFound\(matches\);\n\s+\},/);
  // The guard's notFound() shows at /guarded/mid, the first match below the boundary's layout: that
  // route's head carries the throwing layout's metadata, though it has none of its own.
  assert.match(section, /error\.routeId = "\/guarded\/mid"/);
  assert.match(out["src/routes/guarded/mid/route.tsx"] ?? "", /head: \(ctx\) => routeHead\(undefined, ctx\)/);
  assert.doesNotMatch(out["src/routes/guarded/route.tsx"] ?? "", /routeHead/);
});

test("not-found replaces the first match below the boundary's layout", async () => {
  const out = await migrate({
    "app/area/layout.tsx": `export default function Area({ children }) { return <section>{children}</section>; }`,
    "app/area/not-found.tsx": page("AreaMissing"),
    "app/area/section/layout.tsx": `import { notFound } from "next/navigation"; export default async function Section() { notFound(); }`,
    "app/area/section/not-found.tsx": page("SectionMissing"),
    "app/area/section/leaf/page.tsx": page("Leaf"),
    "app/area/other/layout.tsx": `export default function Other({ children }) { return <div>{children}</div>; }`,
    "app/area/other/leaf/page.tsx": `import { notFound } from "next/navigation"; export default function Leaf() { notFound(); }`,
  });
  const section = out["src/routes/area/section/route.tsx"]!;
  assert.match(section, /error\.routeId = "\/area\/section"/);
  assert.match(section, /import NotFound from "[^"]+app\/area\/not-found";/);
  assert.doesNotMatch(out["src/routes/area/route.tsx"]!, /notFoundComponent/);
  assert.match(out["src/routes/area/section/leaf/index.tsx"]!, /app\/area\/section\/not-found/);
  assert.match(out["src/routes/area/other/route.tsx"]!, /app\/area\/not-found/);
  assert.match(out["src/routes/area/other/leaf/index.tsx"]!, /}, "\/area\/other"\);/);
});

// Built and served: /shop and /files were 200 with an empty path; they are 404, as in Next.js.
test("a required catch-all page or route handler answers its bare URL with a 404, as Next.js does", async () => {
  const out = await migrate({
    "app/shop/[...path]/page.tsx": `export default async function Shop({ params }: { params: Promise<{ path: string[] }> }) {\n  return <p>{(await params).path.join("/")}</p>;\n}\n`,
    "app/files/[...rest]/route.ts": `export async function GET(_request: Request, { params }: { params: Promise<{ rest: string[] }> }) {\n  return new Response((await params).rest.join("/"));\n}\n`,
    "app/docs/[[...slug]]/page.tsx": page("Docs"),
  });
  // The bare URL is no page: the root's 404, the same rule as a layout's URL with no page (src/start/no-page.ts).
  const shop = out["src/routes/shop/$.tsx"] ?? "";
  // A statement body (an expression body makes its return type circular through the route tree), before
  // the loader (TanStack Router infers the loader's context from beforeLoad, in property order).
  assert.match(shop, /createFileRoute\("\/shop\/\$"\)\(\{\n  beforeLoad: \(\{ matches \}\) => \{\n    noPageNotFound\(matches\);\n  \},\n  loaderDeps: \(\{ search \}\) => \(\{ search \}\),\n  preload: false,\n  loader: /);
  assert.match(shop, /import \{ noPageNotFound \} from "\.\.\/\.\.\/start\/no-page";/);
  assert.match(shop, /staticData: \{ nextToStartPage: "splat", nextToStartParams: /);
  assert.match(out["src/routes/docs/$.tsx"] ?? "", /staticData: \{ nextToStartPage: true, /);
  const handler = out["src/routes/files/$/route.ts"]!;
  assert.match(handler, /GET: \(\{ request, params, pathname \}\) => \(params\._splat \? \(async \(\) => \{ const \{ GET \} = await loadHandler\(\);/);
  assert.match(handler, /return appRouteResponse\(\(\) => GET\(toNextRequest\(request\), \{ params: syncable\(nextParams\(params, pathname, \[\["rest","splat",1\]\], "handler"\)\) \} as unknown as Parameters<typeof GET>\[1\]\)\); \}\)\(\) : new Response\("Not Found", \{ status: 404 \}\)\),/);
  // An optional catch-all serves its bare URL.
  assert.doesNotMatch(out["src/routes/docs/$.tsx"] ?? "", /throw notFound/);
});

// Built and served: POST to a GET-only route.ts rendered the page's HTML with a 200; now 405, and
// OPTIONS is a 204 with Allow, as next start answers (autoImplementMethods).
test("a route handler answers the methods it doesn't export as Next.js does: OPTIONS with Allow, the rest 405", async () => {
  const out = await migrate({ "app/api/items/route.ts": `export async function GET() {\n  return Response.json([]);\n}\nexport async function POST(request: Request) {\n  return Response.json(await request.json(), { status: 201 });\n}\n` });
  const text = out["src/routes/api/items/route.ts"]!;
  assert.match(text, /      OPTIONS: \(\) => new Response\(null, \{ status: 204, headers: \{ Allow: "GET, HEAD, OPTIONS, POST" \} \}\),\n/);
  for (const method of ["PUT", "DELETE", "PATCH"]) assert.match(text, new RegExp(`      ${method}: \\(\\) => new Response\\(null, \\{ status: 405 \\}\\),\\n`));
  // HEAD runs GET, which Start does itself.
  assert.doesNotMatch(text, /HEAD:/);
});

// Built and served with Start 1.170.0: the form renders with plugin-rsc's action field, and posting
// it without JavaScript answers 200 without running the action, where Next.js runs it.
test("an inline server action is flagged with its line; a \"use server\" module's are not", async () => {
  const { flagged } = await outputOf({
    "app/actions.ts": `"use server";\nexport async function save(form: FormData) {\n  "use server";\n  return form.get("x");\n}\n`,
    "app/form/page.tsx": `export default function FormPage() {\n  async function inline(form: FormData) {\n    "use server";\n    console.log(form.get("x"));\n  }\n  return <form action={inline}><input name="x" /></form>;\n}\n`,
  });
  const actions = flagged.filter((f) => /server action/.test(f.why));
  assert.deepEqual(actions.map((f) => [f.file, f.line]), [["app/form/page.tsx", 2]]);
  assert.match(actions[0]!.why, /^inline server action inline doesn't run on the migrated app: with JavaScript the browser throws "Unsupported Flight action reference".*Move it to a "use server" module/);
});

// A built app in Chromium (December 16): inline actions in a page form, passed as a prop, closing over a
// value, and in a layout all failed, with and without JavaScript. Every one is flagged and counted up front.
test("every inline server action shape is flagged, and the headline counts them", async () => {
  const action = (name: string, body = "") => `  async function ${name}() {\n    "use server";\n    ${body}\n  }\n`;
  const { flagged, summary } = await outputOf({
    "app/form/page.tsx": `export default function Page() {\n${action("save")}  return <form action={save} />;\n}\n`,
    "app/prop/page.tsx": `import { Button } from "./button";\nexport default function Page() {\n${action("ping")}  return <Button act={ping} />;\n}\n`,
    "app/prop/button.tsx": `"use client";\nexport function Button({ act }: { act: () => Promise<void> }) { return <button onClick={() => act()}>go</button>; }\n`,
    "app/closure/page.tsx": `export default async function Page() {\n  const owner = "x";\n${action("keep", "console.log(owner);")}  return <form action={keep} />;\n}\n`,
    "app/area/layout.tsx": `export default function Layout({ children }: { children: React.ReactNode }) {\n${action("track")}  return <section><form action={track} />{children}</section>;\n}\n`,
    "app/area/page.tsx": `export default function Page() { return <p>area</p>; }\n`,
  });
  const inline = flagged.filter((f) => f.why.startsWith("inline server action"));
  assert.deepEqual(inline.map((f) => f.file).sort(), ["app/area/layout.tsx", "app/closure/page.tsx", "app/form/page.tsx", "app/prop/page.tsx"]);
  assert.match(summary, /\n4 inline server actions \(a "use server" function inside a component\) won't run: move each to a "use server" module; flagged with each file and line\./);
});

test("a next.config that exports a function of the phase is called with it; next/constants becomes its stand-in, other requires stay calls", async () => {
  const out = await migrate({
    "next.config.js": `const { PHASE_DEVELOPMENT_SERVER } = require("next/constants");\nconst path = require("node:path");\nmodule.exports = (phase, { defaultConfig }) => {\n  return {\n    reactStrictMode: phase === PHASE_DEVELOPMENT_SERVER,\n    env: { ROOT: path.resolve(".") },\n    async rewrites() {\n      return [{ source: "/a", destination: "/b" }];\n    },\n  };\n};\n`,
  });
  // tests/generated.test.ts typechecks this file and runs it; here, that next/constants (now a TypeScript
  // stand-in, which only an import loads) became an import and the other require stayed a call, through a real one.
  const config = out["app.config.ts"]!;
  assert.match(config, /\nimport \{ PHASE_DEVELOPMENT_SERVER \} from "\.\/src\/start\/next\/constants";\n/);
  assert.match(config, /^const path = require\("node:path"\);$/m);
  assert.match(config, /^import \{ createRequire as __nextToStartCreateRequire \} from "node:module";\nconst require = __nextToStartCreateRequire\(import\.meta\.url\);$/m);
  assert.ok(out["src/start/next/constants.ts"]);
});

test("a route whose segment TanStack can't spell back is skipped and flagged, and the rest still moves", async () => {
  const files = { "app/$price/page.tsx": page("Price"), "app/ok/page.tsx": page("Ok") };
  const out = await migrate(files);
  assert.ok(out["src/routes/ok/index.tsx"]);
  assert.equal(Object.keys(out).some((f) => f.includes("price")), false);
  const { flagged } = await outputOf(files);
  assert.match(flagged.find((f) => f.file === "app/$price/page.tsx")?.why ?? "", /no unambiguous TanStack file-route id for "\$price"; write this route by hand/);
});

test("app/%5Fsecret (Next.js serves /_secret) is skipped and flagged, and a link to it keeps the stand-in", async () => {
  const files = {
    "app/page.tsx": `import Link from "next/link";\nexport default function Home() {\n  return <Link href="/_secret">secret</Link>;\n}\n`,
    "app/%5Fsecret/page.tsx": page("Secret"),
  };
  const out = await migrate(files);
  assert.match(out["app/page.tsx"]!, /^import Link from "\.\.\/src\/start\/next\/link";/);
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some((f) => f.file === "app/%5Fsecret/page.tsx" && /"_secret"/.test(f.why)));
});

// The proxy boundary: a migration must never build an app that silently lacks the proxy Next.js runs.
// With both proxy.ts and middleware.ts Next.js refuses to build; the migration used to flag it and wire neither, so
// the migrated app built and served every route ungated. Now it stops before anything is written.
test("both proxy.ts and middleware.ts (Next.js refuses to build) stop the migration before anything is written, naming both", async () => {
  const files = {
    "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() {\n  return NextResponse.next();\n}\n`,
    "middleware.ts": `import { NextResponse } from "next/server";\nexport function middleware() {\n  return NextResponse.next();\n}\n`,
  };
  await assert.rejects(migrate(files), /proxy\.ts, middleware\.ts: Next\.js only allows one request boundary\. Nothing was written/);
});

test("a pages API route TanStack can't spell is left out and flagged; the others are written", async () => {
  const handler = `export default function handler(req, res) {\n  res.end("x");\n}\n`;
  const files = { "pages/api/foo_.ts": handler, "pages/api/ok.ts": handler };
  const out = await migrate(files);
  assert.ok(out["src/routes/api/ok/route.ts"]);
  const { flagged } = await outputOf(files);
  assert.match(flagged.find((f) => f.file === "pages/api/foo_.ts")?.why ?? "", /"foo_" means something else to TanStack Router's file routes/);
});

// Built with Vite 8: "Unexpected JSX expression" in app/about/page.js until vite.config compiled it.
test("an app with JSX in .js files gets a Vite plugin that compiles it, as Next.js did; a TypeScript app doesn't", async () => {
  const out = await migrate({
    "app/layout.tsx": null as never,
    "app/page.tsx": null as never,
    "app/layout.jsx": `export default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
    "app/page.jsx": page("Home"),
    "app/about/page.js": page("About"),
  });
  const config = out["vite.config.ts"]!;
  assert.match(config, /import \{ defineConfig, transformWithOxc, type Plugin, type PluginOption \} from "vite";/);
  assert.match(config, /\bjsxInJs\(\),\s*packageAliases\(\),/);
  assert.match(config, /if \(!\/\\\.\[cm\]\?js\$\/\.test\(path\)/);
  assert.doesNotMatch((await migrate({}))["vite.config.ts"]!, /jsxInJs/);
});

test("inherited Next config drives route and convention inventory but is never written or deleted", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { fileURLToPath } = await import("node:url");
  const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
  const params = { app: "apps/web", install: false, finalize: false };
  const rootConfig = `import env from "./config/env.mjs";\n// Shared with another app.\nexport default { pageExtensions: ["page.tsx", "page.ts"], env };\n`;
  const target = {
    "package.json": JSON.stringify({ name: "workspace", private: true, workspaces: ["apps/*"] }),
    "next.config.mjs": rootConfig,
    "config/env.mjs": 'export default { SHARED_KEY: "shared" };',
    "apps/web/package.json": manifest({ name: "web" }),
    "apps/web/src/app/layout.page.tsx": LAYOUT,
    "apps/web/src/app/page.page.tsx": PAGE,
    "apps/web/src/proxy.page.ts": "export function proxy() {}",
    "apps/web/src/instrumentation.page.ts": "export function register() {}",
  };
  const run = await runWorkflow(workflow, { host: "quickjs", target, params });
  assert.equal(run.status, "succeeded", run.error);
  assert.equal(run.changes["next.config.mjs"], undefined);
  assert.equal(run.files["next.config.mjs"], rootConfig);
  assert.match(run.changes["apps/web/src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/proxy\.page\.ts";/);
  assert.match(run.changes["apps/web/src/start/instrumentation-entry.ts"]!, /"\.\.\/instrumentation\.page"/);
  assert.match(run.changes["apps/web/app.config.ts"]!, /"\.\.\/\.\.\/config\/env\.mjs"/);
  assert.match(run.changes["apps/web/src/routes/index.tsx"]!, /page\.page/);
  const flags = (run.output as { flagged: { file: string; why: string }[] }).flagged;
  assert.ok(flags.some(f => f.file === "next.config.mjs" && /apps\/web inherited.*left untouched/.test(f.why)));

  const inherited = await runWorkflow(workflow, { host: "quickjs", target: {
    ...target, "next.config.mjs": "export default { pageExtensions: extensionsFromTheEnvironment() };",
  }, params });
  assert.equal(inherited.status, "failed");
  assert.match(inherited.error ?? "", /proxy\.page\.ts: cannot determine the app's request boundary/);
  assert.deepEqual(Object.keys(inherited.changes), []);
});

test("a Next config outside the migration target stops before install", async () => {
  // runWorkflow copies its target to a fixture, so use the real CLI to keep the ancestor.
  const { spawnSync } = await import("node:child_process");
  const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = mkdtempSync(join(tmpdir(), "ancestor-next-test-"));
  try {
    const target = join(root, "web");
    mkdirSync(join(target, "app"), { recursive: true });
    writeFileSync(join(root, "next.config.js"), 'module.exports = { pageExtensions: ["page.tsx", "page.ts"] };');
    writeFileSync(join(target, "package.json"), manifest());
    writeFileSync(join(target, "app", "layout.tsx"), LAYOUT);
    writeFileSync(join(target, "app", "page.tsx"), PAGE);
    const workflow = fileURLToPath(new URL("../", import.meta.url));
    const cli = fileURLToPath(new URL("../../../node_modules/.bin/codemod", import.meta.url));
    const home = join(root, "home");
    mkdirSync(home);
    const run = spawnSync(cli, ["workflow", "run", "-w", workflow, "-t", target, "--param", "finalize=false",
      "--allow-dirty", "--no-interactive", "--disable-analytics"], {
      cwd: target, encoding: "utf8",
      env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, "config"),
        XDG_DATA_HOME: join(home, "data"), XDG_CACHE_HOME: join(home, "cache") },
    });
    const output = run.stdout + run.stderr;
    assert.equal(run.status, 2, output);
    assert.match(output, /\.\.\/next\.config\.js: Next\.js reads this config outside the migration target[^]*Nothing was written/);
    assert.doesNotMatch(output, /Install dependencies to refresh the lockfile|Check the refreshed lockfile passes a frozen install/);
    assert.equal(existsSync(join(target, "src/start/migration.json")), false);
    assert.equal(existsSync(join(target, "node_modules")), false);
    assert.equal(readFileSync(join(target, "app", "page.tsx"), "utf8"), PAGE);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The fixture: /robots.txt was a 404. This shape (a monorepo, src/app, robots.ts reading
// env through the ~ alias beside route handler folders) builds and serves /robots.txt with a 200 now.
test("robots.ts in a monorepo app's src/app becomes the /robots.txt server route beside the route handler folders", async () => {
  const handler = `export function GET() {\n  return new Response("x");\n}\n`;
  const out = await migrate({
    "package.json": JSON.stringify({ name: "root", private: true, workspaces: ["apps/*"] }),
    "app/layout.tsx": null as never,
    "app/page.tsx": null as never,
    "apps/nextjs/package.json": JSON.stringify({ name: "nextjs", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" } }),
    "apps/nextjs/tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "~/*": ["./src/*"] } } }),
    "apps/nextjs/src/env.ts": `export const env = { NEXT_PUBLIC_BASE_URL: "https://example.com" };\n`,
    "apps/nextjs/src/app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
    "apps/nextjs/src/app/page.tsx": page("Home"),
    "apps/nextjs/src/app/robots.ts": `import type { MetadataRoute } from "next";\nimport { env } from "~/env";\n\nexport default function robots(): MetadataRoute.Robots {\n  return { rules: { userAgent: "*", allow: "/" }, sitemap: \`\${env.NEXT_PUBLIC_BASE_URL}/sitemap.xml\` };\n}\n`,
    "apps/nextjs/src/app/sitemap.xml/route.ts": handler,
    "apps/nextjs/src/app/llms.txt/route.ts": handler,
  });
  const robots = out["apps/nextjs/src/routes/robots[.]txt.ts"]!;
  assert.match(robots, /import type \* as HandlerSource from "\.\.\/app\/robots";/);
  assert.match(robots, /loadHandler\(\): Promise<typeof HandlerSource>/);
  assert.match(out["apps/nextjs/src/start/rsc-requests.ts"]!, /"apps\/nextjs\/src\/app\/robots\.ts": \(\) => import\("\.\.\/app\/robots"\)/);
  assert.match(robots, /createFileRoute\("\/robots\.txt"\)/);
  assert.match(robots, /GET: async \(\) => new Response\(robotsToText\(\(await loadHandler\(\)\)\.default\(\)\), \{ headers: \{ "Content-Type": "text\/plain" \} \}\)/);
  assert.ok(out["apps/nextjs/src/routes/sitemap[.]xml/route.ts"]);
  assert.ok(out["apps/nextjs/src/routes/llms[.]txt/route.ts"]);
});

test("a root layout whose <html> held only <body> keeps one fragment, not a fragment in a fragment", async () => {
  const out = await migrate({});
  assert.equal(out["app/layout.tsx"], `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <>{children}</>\n  );\n}\n`);
});

test("static metadata files under app are served at their original URL and MIME type", async () => {
  const out = await migrate({
    "app/robots.txt": "User-agent: *\nDisallow: /private/\n",
    "app/sitemap.xml": "<urlset />\n",
    "app/manifest.json": '{"name":"Site"}\n',
  });
  for (const [name, extension, type] of [
    ["robots", "txt", "text/plain"],
    ["sitemap", "xml", "application/xml"],
    ["manifest", "json", "application/manifest+json"],
  ]) {
    const route = out[`src/routes/${name}[.]${extension}.ts`]!;
    assert.ok(route.includes(`from "../../app/${name}.${extension}?raw"`));
    assert.ok(route.includes(`createFileRoute("/${name}.${extension}")`));
    assert.ok(route.includes(`new Response(body, { headers: { "Content-Type": "${type}"`));
  }
});

test("file-based images and a nested static sitemap keep their Next paths", async () => {
  const out = await migrate({
    "app/favicon.ico": "fake ico",
    "app/icon.png": "fake png",
    "app/blog/page.tsx": `export default function Blog() { return <h1>Blog</h1>; }`,
    "app/blog/apple-icon.png": "fake png",
    "app/blog/opengraph-image.png": "fake png",
    "app/blog/opengraph-image.alt.txt": "Blog alt\n",
    "app/(group)/about/page.tsx": `export default function About() { return <h1>About</h1>; }`,
    "app/(group)/about/twitter-image.gif": "fake gif",
    "app/blog/sitemap.xml": "<urlset />",
  });
  for (const [path, type] of [
    ["favicon.ico", "image/x-icon"],
    ["icon.png", "image/png"],
    ["blog/apple-icon.png", "image/png"],
    ["blog/opengraph-image.png", "image/png"],
    ["about/twitter-image-12x8i5.gif", "image/gif"],
    ["blog/sitemap.xml", "application/xml"],
  ]) {
    const route = out[`src/routes/${path.replaceAll(".", "[.]")}.ts`];
    assert.ok(route, path);
    assert.ok(route.includes(`createFileRoute("/${path}")`));
    assert.ok(route.includes(`"Content-Type": "${type}"`));
    assert.ok(route.includes("public, max-age=0, must-revalidate"));
  }
  assert.match(out["src/routes/__root.tsx"]!, /favicon\.ico/);
  assert.match(out["src/routes/__root.tsx"]!, /\/icon\.png/);
  assert.match(out["src/routes/blog/index.tsx"]!, /\/blog\/apple-icon\.png/);
  assert.match(out["src/routes/blog/index.tsx"]!, /alt: "Blog alt"/);
});

test("conflicting robots file and module are flagged instead of silently choosing the file", async () => {
  const app = {
    "app/robots.txt": "User-agent: *\n",
    "app/robots.ts": `export default function robots() { return { rules: { userAgent: "*" } }; }`,
  };
  const result = await outputOf(app);
  assert.ok(result.flagged.some(flag => flag.file === "app/robots.txt" && /app\/robots\.ts.*both serve.*\/robots\.txt/.test(flag.why)));
  assert.equal((await migrate(app))["src/routes/robots[.]txt.ts"], undefined);
});

test("file-based metadata images reach the head of a client page or layout", async () => {
  const out = await migrate({
    "app/contact/page.tsx": `"use client"; export default function Contact() { return <p>Contact</p>; }`,
    "app/contact/opengraph-image.png": "fixture",
    "app/portal/layout.tsx": `"use client"; export default function Layout({ children }) { return <main>{children}</main>; }`,
    "app/portal/page.tsx": `export default function Portal() { return <p>Portal</p>; }`,
    "app/portal/icon.png": "fixture",
  });
  assert.match(out["src/routes/contact/index.tsx"]!, /head: \(\) => metadataToHead[\s\S]*\/contact\/opengraph-image\.png/);
  assert.match(out["src/routes/portal/route.tsx"]!, /head: \(\) => metadataToHead[\s\S]*\/portal\/icon\.png/);
});

test("a next.config only running it would give is flagged and kept, not guessed", async () => {
  const config = `export default (phase) => {\n  if (phase === "phase-development-server") return { basePath: "/dev" };\n  return { basePath: "" };\n};\n`;
  const out = await migrate({ "next.config.mjs": config });
  assert.equal(out["next.config.mjs"], undefined);
  assert.match(out["app.config.ts"]!, /export default \{\} satisfies NextConfig;/);
  const { flagged } = await outputOf({ "next.config.mjs": config });
  const whys = flagged.filter((f) => f.file === "next.config.mjs").map((f) => f.why);
  assert.ok(whys.some((why) => /^cannot identify a single static config object.*It stays as it is and app\.config\.ts is empty/s.test(why)), whys.join("\n"));
  // Its pageExtensions are unknown too, so the route inventory is provisional, and the run says so.
  assert.ok(whys.some((why) => /pageExtensions couldn't be read/.test(why)), whys.join("\n"));
});

test("spread and computed next.config options are flagged with their line", async () => {
  const { flagged } = await outputOf({
    "next.config.ts": `import base from "./shared";
export default {
  ...base,
  [process.env.KEY ?? "fixture-private-key"]: true,
};`,
  });
  const unread = flagged.filter(f => f.file === "next.config.ts" && /not evaluated/.test(f.why));
  assert.deepEqual(
    unread.map(f => [f.line, f.why.split(":")[0]]),
    [[3, "Unread next.config spread (...base)"], [4, "Unread next.config computed key (expression at this line)"]],
  );
  for (const { why } of unread) {
    assert.match(why, /not evaluated; it may set or replace .* and other settings\./);
    assert.match(why, /Security headers may be missing or wrong\. Login redirects may be missing or wrong\./);
    assert.match(why, /compare headers, redirects, rewrites and basePath in \.next\/routes-manifest\.json with app\.config\.ts/);
  }
  assert.doesNotMatch(JSON.stringify(flagged), /fixture-private-key/);
});

// the fixture: `{ ...nextConfig, ...platformConfig }` with `export default {}` behind it skipped middleware.ts, so `/` lost its locale redirect.
test("a spread of an imported config that is empty sets nothing: middleware.ts is wired and the spread isn't flagged", async () => {
  const files = {
    "extra.config.mjs": "/** @type {import('next').NextConfig} */\nexport default {};\n",
    "next.config.mjs": `import extra from "./extra.config.mjs";\nexport default { skipTrailingSlashRedirect: true, ...extra };\n`,
    "middleware.ts": `import { NextResponse } from "next/server";\nexport function middleware() {\n  return NextResponse.next();\n}\n`,
  };
  const out = await migrate(files);
  assert.match(out["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts";/);
  const { flagged } = await outputOf(files);
  assert.deepEqual(flagged.filter((f) => f.file === "next.config.mjs" || /pageExtensions|request boundary/.test(f.why)), []);
});

// A plugin wrapper that can set pageExtensions makes them unknown; one not installed is assumed, and flagged.
test("a config wrapped in a plugin whose code sets pageExtensions still wires middleware.ts, flagged; an uninstalled plugin wires it and says so", async () => {
  const middleware = `import { NextResponse } from "next/server";\nexport function middleware() {\n  return NextResponse.next();\n}\n`;
  const sets = {
    "node_modules/mdx-plugin/package.json": JSON.stringify({ name: "mdx-plugin", version: "1.0.0", main: "index.js" }),
    "node_modules/mdx-plugin/index.js": `module.exports = () => (config) => ({ ...config, pageExtensions: ["page.tsx"] });\n`,
    "next.config.mjs": `import createMDX from "mdx-plugin";\nconst withMDX = createMDX();\nexport default withMDX({});\n`,
    "middleware.ts": middleware,
  };
  // Running a proxy Next.js might not have run fails closed; leaving it out failed open (the omitted proxy case).
  assert.match((await migrate(sets))["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts";/);
  assert.ok((await outputOf(sets)).flagged.some((f) => /^withMDX \(from mdx-plugin\) may set pageExtensions: middleware\.ts is moved as the request boundary anyway/.test(f.why)));
  const missing = {
    "next.config.mjs": `import createNextIntlPlugin from "not-installed-plugin";\nconst withNextIntl = createNextIntlPlugin();\nexport default withNextIntl({});\n`,
    "middleware.ts": middleware,
  };
  assert.match((await migrate(missing))["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts";/);
  assert.ok((await outputOf(missing)).flagged.some((f) => f.file === "next.config.mjs" && /withNextIntl \(from not-installed-plugin, not installed, or a symlink the migration doesn't follow\) wasn't read, so Next\.js's default pageExtensions were assumed[^]*would hide a renamed middleware or proxy file/.test(f.why)));
});

test("a single middleware under unknown pageExtensions is wired and flagged, without a delete-the-other warning", async () => {
  const files = {
    "next.config.mjs": `import extensions from "./options.mjs";\nexport default { ...extensions };\n`,
    "middleware.ts": `export default function middleware() { return new Response(null); }\n`,
  };
  assert.match((await migrate(files))["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/middleware\.ts";/);
  const { flagged } = await outputOf(files);
  const flag = flagged.find(flag => flag.why.includes("middleware.ts is moved as the request boundary anyway"));
  assert.ok(flag, JSON.stringify(flagged));
  assert.doesNotMatch(flag.why, /delete the other/);
});

// The rule, for the request boundary and instrumentation alike: with pageExtensions uncertain,
// a file with a default extension is moved and flagged; one with only another ending (proxy.page.ts, which Next.js runs
// only if the plugin sets that extension) stops the migration before anything is written. Readable pageExtensions
// that include the ending wire it as before.
test("uncertain pageExtensions: proxy.ts and instrumentation.ts are moved and flagged; only proxy.page.ts or instrumentation.page.ts stops the migration", async () => {
  const unreadable = { "next.config.mjs": `import withPlugin from "./plugin.mjs";\nexport default withPlugin({});\n`, "plugin.mjs": `export default (config) => ({ ...config, pageExtensions: config.pageExtensions ?? ["page.ts", "tsx"] });\n` };
  const proxy = `import { NextResponse } from "next/server";\nexport function proxy() {\n  return NextResponse.next();\n}\n`;
  const register = `export async function register() {\n  console.log("registered");\n}\n`;
  const wired = await migrate({ ...unreadable, "proxy.ts": proxy, "instrumentation.ts": register });
  assert.match(wired["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/proxy\.ts";/);
  assert.match(wired["src/start/instrumentation-entry.ts"]!, /import\("\.\.\/\.\.\/instrumentation"\)/);
  const { flagged } = await outputOf({ ...unreadable, "proxy.ts": proxy, "instrumentation.ts": register });
  assert.ok(flagged.some((f) => /proxy\.ts is moved as the request boundary anyway/.test(f.why)), JSON.stringify(flagged));
  assert.ok(flagged.some((f) => /instrumentation\.ts is moved as the instrumentation file anyway/.test(f.why)), JSON.stringify(flagged));
  await assert.rejects(migrate({ ...unreadable, "proxy.page.ts": proxy }), /proxy\.page\.ts: cannot determine the app's request boundary:[^]*Nothing was written/);
  await assert.rejects(migrate({ ...unreadable, "instrumentation.page.ts": register }), /instrumentation\.page\.ts: cannot determine the app's instrumentation file/);
  // Readable pageExtensions that include the ending: proxy.page.ts is the request boundary, as before.
  const readable = await migrate({ "next.config.mjs": `export default { pageExtensions: ["page.ts", "page.tsx"] };\n`, "app/layout.page.tsx": LAYOUT, "app/page.page.tsx": PAGE, "proxy.ts": "export function proxy() {}", "proxy.page.ts": proxy });
  assert.match(readable["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/proxy\.page\.ts";/);
});

test("an uncertain wrapper stops for mixed convention endings, even for an uninstalled or delegating wrapper", async () => {
  const config = {
    "next.config.js": 'const wrap = require("./wrapper.js"); module.exports = wrap({});',
    "wrapper.js": 'module.exports = config => ({ ...config, [["page", "Extensions"].join("")]: ["page.ts", "tsx"] });',
  };
  const proxy = "export function proxy() {}";
  const register = "export function register() {}";
  for (const [files, error] of [
    [{ ...config, "proxy.ts": proxy, "proxy.page.ts": proxy }, /proxy\.page\.ts, proxy\.ts:[^]*Nothing was written/],
    [{ ...config, "proxy.ts": proxy, "src/proxy.mdx": proxy }, /proxy\.ts, src\/proxy\.mdx:[^]*Nothing was written/],
    [{ ...config, "instrumentation.ts": register, "instrumentation.page.ts": register }, /instrumentation\.page\.ts, instrumentation\.ts:[^]*Nothing was written/],
    [{ "next.config.js": 'module.exports = require("uninstalled-plugin")({});', "proxy.ts": proxy, "proxy.page.ts": proxy }, /proxy\.page\.ts, proxy\.ts:[^]*Nothing was written/],
    [{ ...config, "middleware.any-ending": proxy }, /middleware\.any-ending:[^]*Nothing was written/],
  ] as const) {
    await assert.rejects(migrate(files), error);
  }
});

test("unproved pageExtensions stop with a custom proxy but wire and flag a sole default proxy", async () => {
  const config = `const config = { pageExtensions: ["tsx", "ts"] };`;
  for (const code of [
    `${config} ${String.raw`con\u0066ig.pageExtensions = ["page.ts", "tsx"];`} export default config;`,
    `${config} const c = config; c.pageExtensions = ["page.ts", "tsx"]; export default config;`,
    `${config} function makePages(c) { c.pageExtensions = ["page.ts", "tsx"]; } makePages(config); export default config;`,
    `const key = "pageExtensions"; export default { [key]: ["page.ts", "tsx"] };`,
  ]) {
    const base = { "next.config.mjs": code };
    const proxy = "export function proxy() {}";
    await assert.rejects(migrate({ ...base, "proxy.page.ts": proxy }),
      /proxy\.page\.ts: cannot determine the app's request boundary:[^]*Nothing was written/, code);
    const files = { ...base, "proxy.ts": proxy };
    assert.match((await migrate(files))["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/proxy\.ts"/, code);
    assert.ok((await outputOf(files)).flagged.some(flag => /proxy\.ts is moved as the request boundary anyway/.test(flag.why)), code);
  }
});

test("hoisted CommonJS bindings stop for a non-default proxy, but wire and flag a sole proxy.ts", async () => {
  const proxy = 'export function proxy() { return new Response(null, { status: 401 }); }';
  for (const [declaration, name] of [
    ["function module() {}", "module"],
    ["var exports = {};", "exports"],
    ["function require() {}", "require"],
  ] as const) {
    const base = {
      "next.config.js": `module.exports = { pageExtensions: ["page.ts", "tsx"] };\n${declaration}`,
      "proxy.ts": proxy,
    };
    await assert.rejects(migrate({ ...base, "proxy.page.ts": proxy }),
      new RegExp(`proxy\\.page\\.ts, proxy\\.ts:[^]*shadows ${name}[^]*Nothing was written`), declaration);
    assert.match((await migrate(base))["src/start/rsc-requests.ts"]!,
      /export \* as proxyModule from "\.\.\/\.\.\/proxy\.ts"/, declaration);
    assert.ok((await outputOf(base)).flagged.some(flag =>
      flag.why.includes(`shadows ${name}`) && flag.why.includes("proxy.ts is moved as the request boundary anyway")), declaration);
  }
});

test("mutated pageExtensions stop before a frozen install can touch the app", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { fileURLToPath } = await import("node:url");
  const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
  const install = "Install dependencies from the lockfile, so the modules tests import resolve";
  const target = {
    "package.json": manifest(),
    "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }),
    "next.config.mjs": `const config = {}; export default config; config.pageExtensions = ["page.ts", "tsx"];`,
    "app/layout.tsx": LAYOUT,
    "app/page.tsx": PAGE,
    "proxy.page.ts": "export function proxy() {}",
  };
  const run = await runWorkflow(workflow, {
    host: "quickjs", target, params: { finalize: false },
    given: { [install]: { stdout: "", exitCode: 0 } } as never,
  });
  assert.equal(run.status, "failed");
  assert.match(String(run.error ?? run.steps.find(step => step.error)?.error), /proxy\.page\.ts:[^]*config reference[^]*Nothing was written/);
  assert.ok(!run.steps.some(step => step.label === install));
  assert.deepEqual(Object.keys(run.changes), []);
});

test("the convention check rejects a boundary made ambiguous by source config before any install", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { fileURLToPath } = await import("node:url");
  const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
  const target = {
    "package.json": manifest(),
    "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }),
    "next.config.mjs": `const exts = process.env.ROUTE_EXTENSIONS ? ["page.ts", "tsx"] : ["ts", "tsx"]; export default { pageExtensions: exts };`,
    "app/layout.tsx": LAYOUT,
    "app/page.tsx": PAGE,
    "proxy.ts": "export function proxy() {}",
    "proxy.page.ts": "export function proxy() {}",
  };
  const run = await runWorkflow(workflow, { host: "quickjs", target, params: { finalize: false } });
  assert.equal(run.status, "failed");
  const report = (run.output as { report: { issues: { id: string; locations: { file: string }[] }[] } }).report;
  const ownership = report.issues.find(issue => issue.id === "convention-extension-ownership");
  assert.deepEqual(ownership?.locations.map(location => location.file).sort(),
    ["next.config.mjs", "proxy.page.ts", "proxy.ts"]);
  assert.ok(!run.steps.some(step => step.label === "Install dependencies from the lockfile, so the modules tests import resolve"));
  assert.deepEqual(run.changes, {});
});

// The final audit is independent of how the inventory chose the files.
test("an inventory that plans no proxy or instrumentation for an app that has them stops the run before the write", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { fileURLToPath } = await import("node:url");
  const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));
  const INVENTORY = "Inventory the Next.js app: routes, config, fonts, assets";
  const CHECK = "Check the request boundary and instrumentation Next.js runs are both moved";
  const target = {
    "package.json": manifest(),
    "src/app/layout.tsx": LAYOUT,
    "src/app/page.tsx": PAGE,
    "src/proxy.ts": `export function proxy() {\n  return new Response(null, { status: 401 });\n}\n`,
    "src/instrumentation.ts": `export async function register() {}\n`,
  };
  const params = { install: false, finalize: false };
  const first = await runWorkflow(WORKFLOW, { host: "quickjs", target, params, until: INVENTORY });
  const inventory = first.step(INVENTORY).result as Record<string, unknown>;
  assert.equal(inventory.proxyFile, "src/proxy.ts");
  assert.equal(inventory.instrumentationFile, "src/instrumentation.ts");
  for (const blanked of [{ proxyFile: null }, { instrumentationFile: null }]) {
    const run = await runWorkflow(WORKFLOW, { host: "quickjs", target, params, given: { [INVENTORY]: { ...inventory, ...blanked } } as never });
    assert.equal(run.status, "failed", JSON.stringify(blanked));
    assert.match(String(run.step(CHECK).error ?? run.error), "proxyFile" in blanked ? /src\/proxy\.ts: Next\.js runs this request boundary, but the planned server and public-file guard do not both run its pipeline[^]*Nothing was written/ : /src\/instrumentation\.ts: Next\.js runs this instrumentation file, but the planned Nitro startup plugin does not load and register it/);
    assert.deepEqual(Object.keys(run.changes), []);
  }
});

test("the pre-write audit rejects wrong proxy imports and missing Nitro startup wiring even with a correct inventory", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { fileURLToPath } = await import("node:url");
  const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
  const setupStep = "Write vite.config, app.config, server.ts and router.tsx from next.config";
  const checkStep = "Check the request boundary and instrumentation Next.js runs are both moved";
  const target = {
    "package.json": manifest(),
    "next.config.mjs": `export default { pageExtensions: ["page.ts", "tsx"] };`,
    "app/layout.tsx": LAYOUT,
    "app/page.tsx": PAGE,
    "proxy.page.ts": `export function proxy() { return new Response(null, { status: 401 }); }`,
    "proxy.ts": `export function proxy() {}`,
    "instrumentation.page.ts": `export async function register() {}`,
  };
  const params = { install: false, finalize: false };
  const first = await runWorkflow(workflow, { host: "quickjs", target, params, until: setupStep });
  const setup = first.step(setupStep).result as { changes: { path?: string; text?: string }[] };
  for (const [file, correct, wrong, error] of [
    ["src/start/rsc-requests.ts", "proxy.page.ts\"", "proxy.ts\"", /proxy\.page\.ts: Next\.js runs this request boundary/],
    ["vite.config.ts", "rscProxy(),", "", /RSC proxy bridge registration/],
    ["vite.config.ts", '"./src/start/rsc-requests.ts"', '"./not-the-rsc-entry.ts"', /RSC request entry registration/],
    ["src/server.ts", "runNextPipeline(request, { ...pipeline, configPageRouter },", "runNextPipeline(request, {},", /proxy\.page\.ts: Next\.js runs this request boundary/],
    ["vite.config.ts", '"./src/start/instrumentation-entry.ts"', '"./instrumentation.ts"', /instrumentation\.page\.ts: Next\.js runs this instrumentation file/],
    ["src/start/instrumentation-entry.ts", '"../../instrumentation.page"', '"../../instrumentation"', /instrumentation\.page\.ts: Next\.js runs this instrumentation file/],
  ] as const) {
    const changes = setup.changes.map(change => change.path === file && change.text
      ? { ...change, text: change.text.replace(correct, wrong) }
      : change);
    assert.notDeepEqual(changes, setup.changes, file);
    const run = await runWorkflow(workflow, { host: "quickjs", target, params, given: { [setupStep]: { ...setup, changes } } as never });
    assert.equal(run.status, "failed", file);
    assert.match(String(run.step(checkStep).error ?? run.error), error);
    assert.deepEqual(Object.keys(run.changes), []);
  }
});

test("the pre-write audit also checks the generated vite.config.mts in a CommonJS app", async () => {
  const out = await migrate({
    "package.json": manifest({ type: "commonjs" }),
    "src/proxy.ts": `export function proxy() { return new Response(null, { status: 401 }); }`,
    "src/instrumentation.ts": `export function register() {}`,
  }, "src/app");
  assert.match(out["vite.config.mts"]!, /src\/start\/static-proxy-entry\.ts/);
  assert.match(out["vite.config.mts"]!, /src\/start\/instrumentation-entry\.ts/);
});

test("the physical audit sees symlink candidates the file inventory doesn't list", async () => {
  const { runWorkflow } = await import("./harness.ts");
  const { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const target = mkdtempSync(join(tmpdir(), "next-convention-link-"));
  try {
    for (const [file, text] of Object.entries({
      "package.json": manifest(),
      "next.config.mjs": `export default { pageExtensions: getExtensions() };`,
      "src/app/layout.tsx": LAYOUT,
      "src/app/page.tsx": PAGE,
      "src/proxy.ts": "export function proxy() {}",
    })) {
      mkdirSync(dirname(join(target, file)), { recursive: true });
      writeFileSync(join(target, file), text);
    }
    symlinkSync("proxy.ts", join(target, "src/proxy.page.ts"));
    const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
    const run = await runWorkflow(workflow, { host: "quickjs", target, params: { install: false, finalize: false } });
    assert.equal(run.status, "failed");
    assert.match(String(run.error ?? run.steps.find(step => step.error)?.error), /src\/proxy\.page\.ts, src\/proxy\.ts:[^]*Nothing was written/);
    assert.deepEqual(Object.keys(run.changes), []);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

test("next/link and next/navigation re-exported through a barrel point at the stand-ins and are counted as kept", async () => {
  const files = {
    "app/ui/next.ts": `export { default as Link } from "next/link";\nexport { useRouter, notFound } from "next/navigation";\n`,
    "app/ui/index.ts": `export * from "./next";\n`,
    "app/page.tsx": `import { Link } from "./ui";\nexport default function Home() {\n  return <Link href="/">Home</Link>;\n}\n`,
  };
  const out = await migrate(files);
  assert.equal(out["app/ui/next.ts"], `export { default as Link } from "../../src/start/next/link";\nexport { useRouter, notFound } from "../../src/start/next/navigation";\n`);
  const { navigation } = (await outputOf(files)) as unknown as { navigation: { kept: Record<string, number> } };
  assert.deepEqual(navigation.kept, {
    "re-exported from next/link by app/ui/next.ts: uses through it keep the stand-in": 1,
    "re-exported from next/navigation by app/ui/next.ts: uses through it keep the stand-in": 2,
  });
});

test("pageExtensions built with a spread is flagged once and the run still moves the routes", async () => {
  const config = `const exts = ["tsx", "ts"];\nexport default { pageExtensions: [...exts, "mdx"] };\n`;
  const out = await migrate({ "next.config.mjs": config, "app/about/page.tsx": page("About") });
  assert.ok(out["src/routes/about/index.tsx"]);
  const { flagged } = await outputOf({ "next.config.mjs": config });
  const pageExtensions = flagged.filter((f) => /pageExtensions/.test(f.why));
  assert.deepEqual(pageExtensions.map((f) => [f.file, f.line]), [["next.config.mjs", 2]]);
  assert.match(pageExtensions[0]!.why, /otherwise Next\.js's default extensions; check that every route was moved/);
});

test("route segment config Start has no counterpart for is flagged; force-dynamic and revalidate 0 are not", async () => {
  const { flagged } = await outputOf({
    "app/isr/page.tsx": `export const revalidate = 60;\nexport const dynamicParams = false;\nexport default function Isr() {\n  return <p>isr</p>;\n}\n`,
    "app/edge/route.ts": `export const runtime = "edge";\nexport const dynamic = "force-static";\nexport function GET() {\n  return new Response("edge");\n}\n`,
    "app/ok/page.tsx": `export const dynamic = "force-dynamic";\nexport const revalidate = 0;\nexport default function Ok() {\n  return <p>ok</p>;\n}\n`,
  });
  const segment = flagged.filter((f) => /^export const/.test(f.why)).map((f) => [f.file, f.why.split(":")[0]]);
  assert.deepEqual(segment, [
    ["app/edge/route.ts", 'export const dynamic = "force-static"'],
    ["app/edge/route.ts", 'export const runtime = "edge"'],
    ["app/isr/page.tsx", "export const dynamicParams = false"],
    ["app/isr/page.tsx", "export const revalidate = 60"],
  ]);
});

test("an ES next.config's next/constants import goes to the stand-in, not away", async () => {
  const out = await migrate({
    "next.config.mjs": `import { PHASE_PRODUCTION_BUILD } from "next/constants";\nexport default function config(phase) {\n  return { env: { BUILDING: String(phase === PHASE_PRODUCTION_BUILD) } };\n}\n`,
  });
  assert.match(out["app.config.ts"]!, /\nimport \{ PHASE_PRODUCTION_BUILD \} from "\.\/src\/start\/next\/constants";/);
  assert.match(out["app.config.ts"]!, /= function config\(phase\) \{/);
});

test("a page keeps its own head on its 404, and a static one on the 404 of a layout guard above it", async () => {
  const out = await migrate({
    "app/not-found.tsx": page("Missing"),
    "app/plain/page.tsx": `import { notFound } from "next/navigation";\nexport const metadata = { title: "Plain" };\nexport default async function Plain() { if (await Promise.resolve(true)) notFound(); return <p>plain</p>; }\n`,
    "app/made/[id]/page.tsx": `import { notFound } from "next/navigation";\nexport async function generateMetadata() { return { title: "Made" }; }\nexport default async function Made() { if (await Promise.resolve(true)) notFound(); return <p>made</p>; }\n`,
    "app/bare/page.tsx": `import { notFound } from "next/navigation";\nexport default async function Bare() { if (await Promise.resolve(true)) notFound(); return <p>bare</p>; }\n`,
    "app/gate/layout.tsx": `import { notFound } from "next/navigation";\nexport default async function Gate({ children }) { if (await Promise.resolve(true)) notFound(); return <section>{children}</section>; }\n`,
    "app/gate/fixed/page.tsx": `export const metadata = { title: "Fixed" };\nexport default function Fixed() { return <p>fixed</p>; }\n`,
    "app/gate/made/page.tsx": `export async function generateMetadata() { return { title: "Made" }; }\nexport default function Made() { return <p>made</p>; }\n`,
    "app/open/layout.tsx": `export default function Open({ children }) { return <section>{children}</section>; }\n`,
    "app/open/fixed/page.tsx": `export const metadata = { title: "Fixed" };\nexport default function Fixed() { return <p>fixed</p>; }\n`,
  });
  const route = (path: string) => out[`src/routes/${path}`] ?? "";
  // The page's loader throws before it returns a head: the work computes it again for the 404.
  assert.match(route("plain/index.tsx"), /blockingRouteWork\(async \(\) => \{[\s\S]+\}, "__root__", \(\) => metadataToHead\(metadata, undefined\)\);/);
  assert.match(route("made/$id/index.tsx"), /, "__root__", async \(\) => metadataToHead\(await \(generateMetadata as [^\n]+, undefined\)\);/);
  // Nothing to keep without metadata.
  assert.match(route("bare/index.tsx"), /blockingRouteWork\(async \(\) => \{[\s\S]+\}, "__root__"\);/);
  // Behind a layout guard the page never loads: static metadata gets a loader the guard's beforeLoad calls.
  assert.match(route("gate/fixed/index.tsx"), /const loadStaticHead = createServerFn\(\{ method: "GET" \}\)[\s\S]+metadataToHead\(metadata, undefined\)/);
  assert.match(route("gate/fixed/index.tsx"), /staticData: \{ nextToStartPage: true, nextToStartSegments: \["gate","fixed"\], nextToStartHead: loadStaticHead \}/);
  assert.match(route("gate/route.tsx"), /return guardWithPageHead\(guardLayout\(\{ data: \{ params: params as Record<string, string> \} \}\), matches\);/);
  // generateMetadata doesn't run behind a failed guard, and a layout with no guard needs no loader.
  assert.doesNotMatch(route("gate/made/index.tsx"), /loadStaticHead|nextToStartHead/);
  assert.doesNotMatch(route("open/fixed/index.tsx"), /loadStaticHead|nextToStartHead/);
  assert.doesNotMatch(route("open/route.tsx"), /guardWithPageHead/);
});

test("the hydrated default 404 may replace page metadata, not unrelated calls", async () => {
  const flagged = (await outputOf({
    "app/missing/page.tsx": `import { notFound as stop } from "next/navigation";
export const metadata = { title: "Entry", openGraph: { title: "Card" } };
export default function Page() { stop(); }`,
    "app/nohead/page.tsx": `import { notFound } from "next/navigation"; export default function Page() { notFound(); }`,
    "app/control/page.tsx": `export const metadata = { title: "Article" }; function notFound() { return null; } export default function Page() { return notFound(); }`,
  })).flagged.filter(item => item.why.includes("hydrated 404 head"));
  assert.deepEqual(flagged.map(item => [item.file, item.line]), [["app/missing/page.tsx", 3]]);
  assert.match(flagged[0]!.why, /title.*canonical.*social.*robots/);
});

test("file icons carry their known MIME and SVG size; binary sizes are reported without guessing", async () => {
  const files = { "app/icon.svg": "<svg/>", "app/apple-icon.png": "fixture", "app/other.png": "ordinary" };
  const result = await outputOf(files);
  assert.deepEqual(result.flagged.filter(item => item.why.includes("intrinsic sizes")).map(item => item.file), ["app/apple-icon.png"]);
  const root = (await migrate(files))["src/routes/__root.tsx"]!;
  assert.match(root, /icon\.svg[^}]+type: "image\/svg\+xml", sizes: "any"/);
  assert.match(root, /apple-icon\.png[^}]+type: "image\/png"/);
  assert.doesNotMatch(root, /apple-icon\.png[^}]+sizes:/);
});

test("only a page sharing its source folder with a metadata layout skips that layout's template", async () => {
  const title = `export const metadata = { title: { default: 'Notes', template: '%s / Notes' } };\n`;
  const out = await migrate({
    "app/layout.tsx": title + LAYOUT, "app/page.tsx": title + PAGE,
    "app/journal/layout.tsx": title + `export default function Layout({children}) { return <div>{children}</div> }`,
    "app/journal/page.tsx": title + PAGE, "app/journal/entry/page.tsx": title + PAGE,
  });
  assert.match(out["src/routes/index.tsx"]!, /sameSegmentLayout: true/);
  assert.match(out["src/routes/journal/index.tsx"]!, /sameSegmentLayout: true/);
  assert.doesNotMatch(out["src/routes/journal/entry/index.tsx"]!, /sameSegmentLayout: true/);
});

test("same-folder pages reapply social file overlays after replacing a layout family", async () => {
  const out = await migrate({
    "app/layout.tsx": LAYOUT,
    "app/opengraph-image.png": "image", "app/twitter-image.png": "image", "app/icon.svg": "<svg/>",
    "app/page.tsx": `export const metadata = { openGraph: { title: "Page OG" }, twitter: null };\n${PAGE}`,
    "app/other/page.tsx": `export const metadata = { openGraph: null };\n${PAGE}`,
  });
  for (const path of ["__root", "index"]) {
    const text = out[`src/routes/${path}.tsx`]!;
    assert.match(text, /openGraph: .*opengraph-image\.png/);
    assert.match(text, /twitter: .*twitter-image\.png/);
  }
  assert.match(out["src/routes/__root.tsx"]!, /icon\.svg/);
  assert.doesNotMatch(out["src/routes/index.tsx"]!, /icon\.svg/);
  assert.doesNotMatch(out["src/routes/other/index.tsx"]!, /opengraph-image|twitter-image/);
});

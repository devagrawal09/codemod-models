import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { execFileSync } from "node:child_process";

import { fileURLToPath } from "node:url";

import { fixtureApp, manifest, migrate, outputOf, runFixture, runWorkflow } from "./harness.ts";

test("client hooks are flagged only from the server side of the app's client boundaries", async () => {
  const files = {
    "tsconfig.json": JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } } }),
    "app/bad/page.tsx": `import { useRouter } from "next/navigation";
      export default function Page() { const router = useRouter(); return <button onClick={() => router.push("/")}>Home</button>; }`,
    "app/layout.tsx": `import { useServerInsertedHTML } from "next/navigation";
      export default function Layout({children}) { useServerInsertedHTML(() => null); return <html><body>{children}</body></html>; }`,
    "app/page.tsx": `import Client from "./client"; import { web, router, path, params } from "@/barrel";
      import type { Type } from "@/only-type";
      import { type Only } from "@/mixed-type";
      export default function Page() { return <><Client />{web()}{router()}{path()}{params()}</>; }`,
    "app/client.tsx": `"use client"; import { useClientSearch } from "@/client-only-hooks";
      import { router } from "@/barrel";
      export default function Client() { useClientSearch(); router(); return null; }`,
    "src/barrel/index.ts": `export { useReportWebVitals as web } from "next/web-vitals";
      export { router, path, params } from "../shared";`,
    "src/shared.ts": `import { useRouter as useNextRouter } from "next/navigation.js";
      import * as nav from "next/navigation";
      export const router = () => useNextRouter();
      export const path = () => nav.usePathname();
      export const params = () => nav["useParams"]();`,
    "src/client-only-hooks.ts": `import { useSearchParams } from "next/navigation"; export const useClientSearch = useSearchParams;`,
    "src/only-type.ts": `import { usePathname } from "next/navigation"; export type Type = ReturnType<typeof usePathname>;`,
    "src/mixed-type.ts": `import { useSearchParams } from "next/navigation"; export type Only = typeof useSearchParams;`,
    "src/orphan.test.ts": `import { useRouter } from "next/navigation"; useRouter();`,
  };
  const { flagged } = await outputOf(files);
  const hooks = flagged.filter(flag => flag.why.includes("Next rejects this at build time"));
  assert.deepEqual(hooks.map(({ file, line, why }) => [file, line, why.match(/'s (\w+)/)?.[1]]), [
    ["app/bad/page.tsx", 1, "useRouter"],
    ["app/layout.tsx", 1, "useServerInsertedHTML"],
    ["src/barrel/index.ts", 1, "useReportWebVitals"],
    ["src/shared.ts", 1, "useRouter"],
    ["src/shared.ts", 4, "usePathname"],
    ["src/shared.ts", 5, "useParams"],
  ]);
  const migrated = await migrate(files);
  assert.match(migrated["app/bad/page.tsx"] ?? "", /import \{ useRouter \} from "\.\.\/\.\.\/src\/start\/next\/navigation"/);
  assert.match(migrated["src/shared.ts"] ?? "", /import \{ useRouter as useNextRouter \} from "next\/navigation\.js"/);
  assert.match(migrated["vite.config.ts"] ?? "", /start\/next\/navigation\.ts/);
});

test("next/root-params exposes only the root layout's params in page and layout server loads", async () => {
  const out = await migrate({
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
  });
  assert.match(out["app/[locale]/[slug]/query.ts"]!, /from "\.\.\/\.\.\/\.\.\/src\/start\/next\/root-params"/);
  assert.match(out["src/start/next/root-params.ts"]!, /export (?:async )?function locale\(/);
  assert.doesNotMatch(out["src/start/next/root-params.ts"]!, /function slug\(/);
  assert.match(out["src/routes/$locale/route.tsx"]!, /withRootParams\(\{ locale: data\.params\["locale"\] \}/);
  assert.match(out["src/routes/$locale/$slug/index.tsx"]!, /withRootParams\(\{ locale: data\.params\["locale"\] \}/);
  const handler = Object.values(out).find(text => text?.includes('createFileRoute("/$locale/api")'));
  assert.ok(handler, "the route handler was converted too");
  assert.doesNotMatch(handler, /withRootParams/);

  const js = stripTypeScriptTypes(out["src/start/next/root-params.ts"]!
    .replace('import "@tanstack/react-start/server-only";', ""));
  const { withRootParams, locale } = await import(`data:text/javascript,${encodeURIComponent(js)}`);
  const results = await Promise.all(["en", "fr"].map(lang => withRootParams({ locale: lang }, async () => {
    await new Promise(resolve => setImmediate(resolve));
    return locale();
  })));
  assert.deepEqual(results, ["en", "fr"]);
  await assert.rejects(locale(), /not in route handlers or server actions/);
});

test("a direct awaited root-param getter in the document tag becomes a matched shell param", async () => {
  const out = await migrate({
    "app/layout.tsx": null,
    "app/page.tsx": null,
    "app/[locale]/layout.tsx": `import { locale as currentLocale } from "next/root-params";
export default async function Layout({ children }) {
  return <html lang={await currentLocale()}><body>{children}</body></html>;
}`,
    "app/[locale]/page.tsx": `export default function Page() { return <p>Hello</p>; }`,
  });
  const shell = out["src/routes/__root.tsx"]!;
  assert.match(shell, /const \{ locale \} = useParams/);
  assert.match(shell, /<html lang=\{locale\}>/);
  assert.doesNotMatch(shell, /root-params|await currentLocale/);
});

test("unsupported root-param shapes stop before writing with the import location", async () => {
  await assert.rejects(migrate({
    "app/layout.tsx": null,
    "app/page.tsx": null,
    "app/[...parts]/layout.tsx": `export default function Layout({ children }) { return <html><body>{children}</body></html>; }`,
    "app/[...parts]/page.tsx": `import { parts } from "next/root-params";
export default async function Page() { return <p>{(await parts()).join("/")}</p>; }`,
  }), /catch-all[\s\S]*app\/\[\.\.\.parts\]\/page\.tsx:1/);
});

const WORKFLOW_PATH = fileURLToPath(new URL("../workflow.ts", import.meta.url));

test("root-param imports in Client Components and Route Handlers are flagged at the import line", async () => {
  const report = await outputOf({
    "app/layout.tsx": null,
    "app/page.tsx": null,
    "app/[locale]/layout.tsx": `export default function Layout({ children }) { return <html><body>{children}</body></html>; }`,
    "app/[locale]/page.tsx": `import { locale } from "next/root-params"; export default async function Page() { return <p>{await locale()}</p>; }`,
    "app/[locale]/client.tsx": `"use client";\nimport { locale } from "next/root-params"; export default function Client() { return <p>{locale.name}</p>; }`,
    "app/[locale]/api/route.ts": `import { locale } from "next/root-params"; export const GET = async () => new Response(await locale());`,
  });
  assert.deepEqual(report.flagged.filter(flag => /next\/root-params is only available/.test(flag.why))
    .map(flag => [flag.file, flag.line, flag.why.match(/cannot be used in ([^;]+)/)?.[1]]).sort(), [
    ["app/[locale]/api/route.ts", 1, "Route Handlers"],
    ["app/[locale]/client.tsx", 2, "Client Components"],
  ]);
});

test("a module-level value the <body> attributes read moves to the root route", async () => {
  const out = await migrate({
    "app/layout.tsx": `const theme = "dark";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={theme}>{children}</body>
    </html>
  );
}
`,
  });
  assert.match(out["src/routes/__root.tsx"]!, /\nconst theme = "dark";\n[\s\S]*<body className=\{theme\}>/);
  assert.doesNotMatch(out["app/layout.tsx"]!, /const theme/);
});

test("a module-level value the layout still reads stays in the layout too", async () => {
  const out = await migrate({
    "app/layout.tsx": `const theme = "dark";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={theme}><main data-theme={theme}>{children}</main></body>
    </html>
  );
}
`,
  });
  assert.match(out["src/routes/__root.tsx"]!, /\nconst theme = "dark";\n/);
  assert.match(out["app/layout.tsx"]!, /^const theme = "dark";/);
});

test("the server entry and public asset handler share proxy.ts's named export", async () => {
  const out = await migrate({
    "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() {\n  return NextResponse.next();\n}\n`,
  });
  assert.match(out["src/start/proxy-pipeline.ts"]!, /const proxy = handlers\.proxy \|\| handlers\.default;/);
  assert.match(out["src/start/proxy-pipeline.ts"]!, /from "virtual:next-to-start\/rsc-proxy"/);
  assert.match(out["vite.config.ts"]!, /import\.meta\.viteRsc\.loadModule\("rsc", "next-requests"\)/);
  assert.match(out["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/proxy\.ts";/);
  assert.match(out["src/server.ts"]!, /import \{ pipeline \} from "\.\/start\/proxy-pipeline";/);
  assert.match(out["vite.config.ts"]!, /src\/start\/static-proxy-entry\.ts/);
  assert.match(out["src/start/static-proxy-entry.ts"]!, /import \{ pipeline \} from "\.\/proxy-pipeline";/);
  assert.match(out["src/start/static-proxy-entry.ts"]!, /export default staticProxy\(inventory, staticHandler, globalMiddleware, headerRules, pipeline, request, filesServedElsewhere\);/);
});

test("a proxy re-export wins over the default; matcher comes from a static direct const, never a runtime export", async () => {
  const files = {
    "proxy.ts": `export default function fallback() {};\nexport { gate as proxy, config } from "./auth";`,
    "auth.ts": `export function gate() {};\nexport const config = { matcher: ["/other"] };`,
  };
  const module = (await migrate(files))["src/start/proxy-pipeline.ts"]!;
  assert.match(module, /const proxy = handlers\.proxy \|\| handlers\.default;/);
  assert.match(module, /if \(typeof proxy !== "function"\) throw/);
  assert.doesNotMatch(module, /const matcher|\/other/);
  assert.ok((await outputOf(files)).flagged.some(({ why }) => /config\.matcher.*matches all paths/.test(why)));
  const direct = await migrate({ "middleware.ts": `export default function fallback() {};\nexport function middleware() {};\nexport const config = { matcher: ["/secret"] } as const;` });
  assert.match(direct["src/start/proxy-pipeline.ts"]!, /const proxy = handlers\.middleware \|\| handlers\.default;/);
  assert.match(direct["src/start/proxy-pipeline.ts"]!, /const matcher = [^\n]*"\/secret"/);
  const computed = { "proxy.ts": `export function proxy() {};\nexport const config = { matcher: ["/other"].slice() };` };
  assert.doesNotMatch((await migrate(computed))["src/start/proxy-pipeline.ts"]!, /const matcher|\/other/);
  assert.ok((await outputOf(computed)).flagged.some(({ why }) => /config\.matcher.*matches all paths/.test(why)));
});

test("parenthesized proxy config stops before writing but TS assertions are accepted, as in Next 16.4.6", async () => {
  for (const value of [
    `({ matcher: ["/secret"] })`,
    `{ matcher: (["/secret"]) }`,
    `({ matcher: ["/secret"] }) as const`,
  ]) {
    const files = { "proxy.ts": `export function proxy() {};\nexport const config = ${value};` };
    await assert.rejects(migrate(files), /Next\.js 16\.4\.6 cannot build.*Webpack or Turbopack.*Write the matcher directly.*Nothing was written/, value);
  }
  for (const value of [
    `{ matcher: ["/secret"] } satisfies object`,
    `<object>{ matcher: ["/secret"] }`,
  ]) {
    const out = await migrate({ "proxy.ts": `export function proxy() {};\nexport const config = ${value};` });
    assert.match(out["src/start/proxy-pipeline.ts"]!, /const matcher = [^\n]*"\/secret"/, value);
  }
});

test("type-only handler exports never count as runtime handlers", async () => {
  for (const source of [
    `export /* comment */ type proxy = string;`,
    `type proxy = string; export { type proxy };`,
    `type Gate = string; export { type Gate as proxy };`,
    `interface proxy {} export type { proxy };`,
  ]) {
    await assert.rejects(migrate({ "proxy.ts": source }), /requires a named proxy or default request handler export\. Nothing was written/, source);
  }
  const out = await migrate({ "proxy.ts": `export type proxy = string; export default function () {}` });
  assert.ok(out["src/start/proxy-pipeline.ts"]);
});

test("empty or handler-less proxy files stop before the write; unparsable source stays for the build to diagnose", async () => {
  for (const source of ["", "/* no handler */", "export function middleware() {}", "export const proxy = undefined;", "export default ({}) satisfies object;"]) {
    await assert.rejects(migrate({ "proxy.ts": source }), /proxy\.ts: Next\.js requires a named proxy or default request handler export\. Nothing was written/);
  }
  const invalid = await migrate({ "proxy.ts": `export function (` });
  assert.match(invalid["src/start/rsc-requests.ts"]!, /export \* as proxyModule from "\.\.\/\.\.\/proxy\.ts";/);
});

test("an intercept inside a parallel slot is flagged separately and a link still targets the real page", async () => {
  const intercepted = "app/feed/@modal/(..)photo/[id]/page.tsx";
  const app = {
    "app/feed/page.tsx": `import Link from "next/link";\nexport default function Feed() { return <Link href="/photo/42">Open photo</Link>; }\n`,
    "app/feed/@modal/default.tsx": "export default function Default() { return null; }\n",
    [intercepted]: "export default function PhotoModal() { return <p>Modal</p>; }\n",
    "app/photo/[id]/page.tsx": "export default function Photo() { return <p>Photo</p>; }\n",
  };
  const result = await outputOf(app);
  assert.ok(result.flagged.some(({ why }) => why.includes("parallel route slot @modal")));
  assert.ok(result.flagged.some(({ file, why }) =>
    file === intercepted && why.includes("intercepting route") && why.includes("/photo/[id]")));
  const out = await migrate(app);
  assert.ok(out["src/routes/photo/$id/index.tsx"]?.includes("app/photo/[id]/page"));
  assert.match(out["app/feed/page.tsx"]!, /to="\/photo\/\$id" params=\{\{ id: "42" \}\}/);
  assert.ok(!Object.keys(out).some(file => file.startsWith("src/routes/") && file.includes("@modal")));
});

test("a package that isn't an ES module gets vite.config.mts, which Vite loads as ESM", async () => {
  const out = await migrate({ "package.json": manifest({ type: undefined }) });
  assert.ok(out["vite.config.mts"]);
  assert.equal(out["vite.config.ts"], undefined);
});

test("React 18 and its types go to React 19", async () => {
  const out = await migrate({
    "package.json": manifest({ dependencies: { next: "16.2.0", react: "^18", "react-dom": "^18" }, devDependencies: { "@types/react": "^18", "@types/react-dom": "^18" } }),
  });
  const pkg = JSON.parse(out["package.json"]!);
  assert.deepEqual([pkg.dependencies.react, pkg.dependencies["react-dom"], pkg.devDependencies["@types/react"], pkg.devDependencies["@types/react-dom"]], ["19.2.7", "19.2.7", "^19.2.0", "^19.2.0"]);
});

// the fixture lists typescript and @types/react only; src/start/client.tsx and html-navigation.ts import react-dom/*.
test("an app with TypeScript and @types/react but no @types/react-dom gets React DOM's types for the stand-ins; one without @types/react doesn't", async () => {
  const typed = JSON.parse((await migrate({
    "package.json": manifest({ devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0" } }),
  }))["package.json"]!);
  assert.equal(typed.devDependencies["@types/react-dom"], "^19.2.0");
  const untyped = JSON.parse((await migrate({ "package.json": manifest({ devDependencies: { typescript: "^5.9.3" } }) }))["package.json"]!);
  assert.equal(untyped.devDependencies?.["@types/react-dom"], undefined);
});

test("next/web-vitals goes to a stand-in on the web-vitals package, which the app then depends on; an app without it gets neither", async () => {
  // apps/website: Next's compiled web-vitals sets e.ab = __dirname, which throws in a Vite client and stopped hydration.
  const files = {
    "app/web-vitals.tsx": `"use client";\nimport { useReportWebVitals } from "next/web-vitals";\n\nexport function WebVitals() {\n  useReportWebVitals((metric) => console.log(metric.name));\n  return null;\n}\n`,
  };
  const out = await migrate(files);
  assert.match(out["app/web-vitals.tsx"]!, /from "\.\.\/src\/start\/next\/web-vitals";/);
  assert.match(out["src/start/next/web-vitals.ts"]!, /export function useReportWebVitals/);
  assert.match(JSON.parse(out["package.json"]!).dependencies["web-vitals"], /^\^6/);
  const { flagged } = await outputOf(files);
  assert.equal(flagged.filter((f) => /web-vitals/.test(f.why)).length, 0);
  const plain = await migrate({});
  assert.equal(plain["src/start/next/web-vitals.ts"], undefined);
  assert.equal(JSON.parse(plain["package.json"]!).dependencies["web-vitals"], undefined);
});

test("the build derives which pages include each server action (vite.config's plugin and its Nitro plugin), and a shared action is flagged when proxy.ts answers by path", async () => {
  // An action runs only for a page that includes it, as Next.js's action manifest
  // says; the migration's own map went stale as soon as a page was added, so the build makes it.
  const files = {
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
    "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport function proxy(request: NextRequest) {\n  if (request.nextUrl.pathname.startsWith("/admin")) return NextResponse.redirect(new URL("/login", request.url));\n  return NextResponse.next();\n}\n`,
    "app/actions.ts": `"use server";\nexport async function save() {\n  return 1;\n}\n`,
    "app/only.ts": `"use server";\nexport async function once() {\n  return 1;\n}\n`,
    "app/button.tsx": `"use client";\nimport { save } from "@/app/actions";\nexport function Button() {\n  return <button onClick={() => save()}>x</button>;\n}\n`,
    "app/public/page.tsx": `import { Button } from "../button";\nexport default function Public() {\n  return <Button />;\n}\n`,
    "app/admin/layout.tsx": `import { save } from "../actions";\nexport default function AdminLayout({ children }: { children: React.ReactNode }) {\n  return <form action={save}>{children}</form>;\n}\n`,
    "app/admin/page.tsx": `import { once } from "../only";\nexport default function Admin() {\n  return <form action={once} />;\n}\n`,
  };
  const out = await migrate(files);
  const vite = out["vite.config.ts"]!;
  assert.match(vite, /import \{ serverFunctionPages \} from "\.\/src\/start\/server-function-pages";/);
  assert.ok(vite.indexOf("serverFunctionPages(),") < vite.indexOf("tanstackStart("), "before Start's compiler");
  assert.match(vite, /plugins: \[[^\]]*"\.\/src\/start\/server-function-pages-runtime\.ts"/);
  assert.match(out["src/start/server-function-pages.ts"]!, /export function serverFunctionPages\(/);
  const { flagged } = await outputOf(files);
  assert.deepEqual(flagged.filter((f) => /part of 2 pages/.test(f.why)).map((f) => f.file), ["app/actions.ts"]);
});

test("next/dynamic with ssr: false in a Server Component is flagged; in a Client Component it isn't", async () => {
  // Next.js refuses it at build time; the stand-in renders it on the server there.
  const { flagged } = await outputOf({
    "app/page.tsx": `import load from "next/dynamic";\nconst Chart = load(() => import("./chart"), { ssr: false });\nexport default function Page() {\n  return <Chart />;\n}\n`,
    "app/chart.tsx": `"use client";\nexport default function Chart() {\n  return <canvas />;\n}\n`,
    "app/client.tsx": `"use client";\nimport dynamic from "next/dynamic";\nexport const Map = dynamic(() => import("./chart"), { ssr: false });\n`,
  });
  assert.deepEqual(flagged.filter((f) => /ssr: false/.test(f.why)).map((f) => [f.file, f.line]), [["app/page.tsx", 2]]);
});

test("next/form imports go to the stand-in", async () => {
  const out = await migrate({
    "app/search.tsx": `import Form from "next/form";\nexport const Search = () => <Form action="/search"><input name="q" /></Form>;\n`,
  });
  assert.match(out["app/search.tsx"]!, /^import Form from "\.\.\/src\/start\/next\/form";/);
});

test("only recognized metadata types from next/types use the metadata stand-in", async () => {
  const app = {
    "app/sitemap.ts": `import { MetadataRoute as Routes } from "next/types";\nexport default function sitemap(): Routes.Sitemap { return []; }\n`,
    "app/other.ts": `import type { Route } from "next/types";\nexport type Path = Route;\n`,
  };
  const out = await migrate(app);
  assert.match(out["app/sitemap.ts"]!, /^import type \{ MetadataRoute as Routes \} from "\.\.\/src\/start\/metadata";/);
  const flagged = (await outputOf(app)).flagged.filter(flag => flag.why.startsWith("next/types"));
  assert.deepEqual(flagged.map(flag => flag.file), ["app/other.ts"]);
});

test("Next-specific CSS scoping and static image object types are flagged, not silently rewritten", async () => {
  const page = `import type { StaticImageData } from "next/image";
export type Image = StaticImageData;
export default function Page() { return <style jsx>{\`p { color: red; }\`}</style>; }
`;
  const output = await outputOf({ "app/page.tsx": page });
  assert.ok(output.flagged.some(flag => flag.file === "app/page.tsx" && flag.line === 1 && flag.why.includes("StaticImageData")));
  assert.ok(output.flagged.some(flag => flag.file === "app/page.tsx" && flag.line === 3 && flag.why.includes("styled-jsx")));
});

test("Pages Router hooks, private route matchers and styled-jsx attributes stay visible", async () => {
  const source = {
    "app/page.tsx": `import { useRouter } from "next/router";
export const OldRouter = useRouter;
export default function Page() { return <><style jsx global>{\`p {}\`}</style><style jsx /><style media="print" /></>; }`,
    "app/router-types.ts": `import type { NextRouter } from "next/router";
export type OldRouter = NextRouter;`,
    "app/matcher.test.ts": `import { getRouteMatcher } from "next/dist/shared/lib/router/utils/route-matcher.js";
export const matcher = getRouteMatcher;`,
  };
  const output = await outputOf(source);
  assert.equal(output.flagged.filter(flag => flag.file === "app/page.tsx" && flag.why.includes("styled-jsx")).length, 2);
  assert.ok(output.flagged.some(flag => flag.file === "app/page.tsx" && flag.line === 1 && flag.why.includes("Pages Router runtime")));
  assert.ok(output.flagged.some(flag => flag.file === "app/router-types.ts" && flag.line === 1 && flag.why.includes("type-only Pages Router")));
  assert.ok(output.flagged.some(flag => flag.file === "app/matcher.test.ts" && flag.line === 1 && flag.why.includes("private Next.js router")));
  const migrated = await migrate(source);
  assert.equal(migrated["app/page.tsx"] ?? source["app/page.tsx"], source["app/page.tsx"]);
  assert.equal(migrated["app/matcher.test.ts"] ?? source["app/matcher.test.ts"], source["app/matcher.test.ts"]);
});

test("static image property reads are flagged on the imported binding without a type import", async () => {
  const result = await outputOf({
    "app/logo.png": "fixture",
    "app/logo.tsx": `import logo from "./logo.png";
export const actual = [logo.src, logo.width, logo.height, logo["blurDataURL"]];
export const unrelated = (logo: { src: string }) => logo.src;
export default function Logo() { return <img src={logo.src} />; }`,
  });
  const reads = result.flagged.filter(flag => flag.file === "app/logo.tsx" && /static image.*URL/i.test(flag.why));
  assert.equal(reads.length, 5);
  assert.deepEqual(reads.map(flag => flag.line).sort(), [2, 2, 2, 2, 4]);
});

test("CJS environment markers resolve through Start's import-only package exports", async () => {
  const out = await migrate({
    "lib/server.cjs": `require("server-only");\nmodule.exports = { server: true };\n`,
  });
  const config = out["vite.config.ts"]!;
  assert.match(config, /specifier === "client-only" && this\.environment\.name === "ssr"/);
  assert.match(config, /const marker = specifier === "server-only" \|\| specifier === "client-only"/);
  assert.match(config, /kind: marker && options\.kind === "require-call" \? "import-statement" : options\.kind/);
});

test("a .js module's next/* imports are rewritten too", async () => {
  const out = await migrate({
    "lib/nav.js": `import Link from "next/link";\nexport { Link };\n`,
  });
  assert.equal(out["lib/nav.js"], `import Link from "../src/start/next/link";\nexport { Link };\n`);
});

test("Next's JSX in .mjs migrates links or keeps stand-ins when the CLI cannot analyze it", async () => {
  const app = {
    "app/about/page.tsx": `import Link from "next/link";\nexport default function About() { return <Link href="/">Home</Link>; }\n`,
    "lib/jsx.mjs": `import Link from "next/link";\nexport const Jsx = () => <Link href="/about">About</Link>;\n`,
    "lib/other.mjs": `export const Other = () => <p>Other</p>;\n`,
  };
  const out = await migrate(app);
  assert.match(out["vite.config.ts"]!, /jsxInJs\(\)/);
  const result = await outputOf(app);
  assert.deepEqual(result.flagged.filter(flag => flag.why.includes("Vite's dependency scan"))
    .map(({ file, line }) => [file, line]).sort(), [["lib/jsx.mjs", 2], ["lib/other.mjs", 1]]);
  const fallback = result.flagged.filter(flag => flag.why.includes("navigation stand-ins"));
  // 2.2.1 rejects .mjs JSX in semantic analysis; 2.3.0 parses it and rewrites both links.
  const version = process.env.CODEMOD_BINARY
    ? /\d+\.\d+\.\d+/.exec(execFileSync(process.env.CODEMOD_BINARY, ["--version"], { encoding: "utf8" }))?.[0]
    : createRequire(import.meta.url)("codemod/package.json").version as string;
  assert.match(version ?? "", /^\d+\.\d+\.\d+$/);
  const [major, minor] = version!.split(".").map(Number);
  if (major === 2 && minor! < 3) {
    assert.deepEqual(fallback.map(({ file, line }) => [file, line]).sort(), [["lib/jsx.mjs", 2], ["lib/other.mjs", 1]]);
    assert.match(result.summary, /Native navigation analysis skipped \(lib\/jsx\.mjs:2, lib\/other\.mjs:1\)/);
    assert.match(out["app/about/page.tsx"]!, /from "\.\.\/\.\.\/src\/start\/next\/link"[\s\S]*<Link href="\/">/);
    assert.match(out["lib/jsx.mjs"]!, /from "\.\.\/src\/start\/next\/link"[\s\S]*<Link href="\/about">/);
    assert.ok(out["src/start/next/link.tsx"]);
  } else {
    assert.deepEqual(fallback, []);
    assert.doesNotMatch(result.summary, /Native navigation analysis skipped/);
    assert.match(out["app/about/page.tsx"]!, /import \{ Link \} from "@tanstack\/react-router"[\s\S]*<Link to="\/">/);
    assert.match(out["lib/jsx.mjs"]!, /import \{ Link \} from "@tanstack\/react-router"[\s\S]*<Link to="\/about">/);
    assert.ok(!out["src/start/next/link.tsx"]);
  }
});

test("a tsconfig.json with block comments and comments after values keeps its options", async () => {
  const out = await migrate({
    "tsconfig.json": `{\n  /* Paths */\n  "compilerOptions": {\n    "strict": true, // always\n    "paths": { "@/*": ["./src/*"] },\n  },\n}\n`,
  });
  const tsconfig = JSON.parse(out["tsconfig.json"]!);
  assert.deepEqual([tsconfig.compilerOptions.strict, tsconfig.compilerOptions.paths["@/*"]], [true, ["./src/*"]]);
});

test("an older @vitejs/plugin-react on the same major is raised to the one Start's plugins need", async () => {
  const out = await migrate({ "package.json": manifest({ devDependencies: { "@vitejs/plugin-react": "6.0.5" } }) });
  assert.equal(JSON.parse(out["package.json"]!).devDependencies["@vitejs/plugin-react"], "6.3.0");
});

test("a route param whose name isn't an identifier is quoted in the page's params", async () => {
  const out = await migrate({ "app/sign-in/[[...sign-in]]/page.tsx": `export default async function SignIn({ params }: { params: Promise<{ "sign-in"?: string[] }> }) {\n  return <p>{(await params)["sign-in"]}</p>;\n}\n` });
  assert.match(out["src/routes/sign-in/index.tsx"]!, /syncable\(\{ "sign-in": undefined \}\)/);
});

test("a root layout without <html> takes its document from the one layout below that renders it, which stays a layout route", async () => {
  // the fixture's apps/website: app/layout.tsx returns its children; (landing)/layout.tsx renders the document.
  const out = await migrate({
    "app/layout.tsx": `import "./globals.css";

export const metadata = { title: "Site" };

export default function RootLayout(props: { children: React.ReactNode }) {
  return props.children;
}
`,
    "app/globals.css": "body { margin: 0; }\n",
    "app/page.tsx": null as never,
    "app/(site)/layout.tsx": `import { cn } from "../../lib/cn";
import { Header } from "./header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("dark")}>
      <body className="min-h-screen">
        <Header />
        {children}
      </body>
    </html>
  );
}
`,
    "app/(site)/header.tsx": `export function Header() {\n  return <header>Site</header>;\n}\n`,
    "app/(site)/page.tsx": `export default function Home() {\n  return <h1>Home</h1>;\n}\n`,
    "lib/cn.ts": `export const cn = (...names: string[]) => names.join(" ");\n`,
  });
  const root = out["src/routes/__root.tsx"]!;
  assert.match(root, /import \{ cn \} from "\.\.\/\.\.\/lib\/cn";/);
  assert.match(root, /<html lang="en" className=\{cn\("dark"\)\}>/);
  assert.match(root, /<body className="min-h-screen">/);
  assert.match(root, /import RootLayout, \{ metadata \} from "\.\.\/\.\.\/app\/layout";/);
  assert.match(root, /import css0 from "\.\.\/\.\.\/app\/globals\.css\?url";/);
  assert.doesNotMatch(out["app/layout.tsx"]!, /globals\.css/);
  const site = out["app/(site)/layout.tsx"]!;
  assert.doesNotMatch(site, /<html|<body|lib\/cn/);
  assert.match(site, /<Header \/>/);
  assert.ok(out["src/routes/_site/route.tsx"]);
});

test("what a layout renders in its <head> stays in the layout when the document moves to the root route", async () => {
  // apps/website's (landing)/layout.tsx put JSON-LD scripts in <head>; they were dropped with it.
  const out = await migrate({
    "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {
  const baseUrl = "https://example.com";
  return (
    <html lang="en">
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ url: baseUrl }) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
`,
  });
  const layout = out["app/layout.tsx"]!;
  assert.match(layout, /<script type="application\/ld\+json" dangerouslySetInnerHTML=\{\{ __html: JSON\.stringify\(\{ url: baseUrl \}\) \}\} \/>/);
  assert.doesNotMatch(layout, /<head>|<html|<body/);
});

test("a document layout that doesn't cover every page stops the run up front, naming the pages outside it", async () => {
  // (fr) writes <html lang="fr">; (ja) renders it through an imported
  // component, which the inventory doesn't see. Next.js renders each route in its own language.
  for (const root of [`export default function RootLayout(props: { children: React.ReactNode }) {\n  return props.children;\n}\n`, null]) {
    const run = await runWorkflow(WORKFLOW_PATH, {
      host: "quickjs",
      params: { install: false, finalize: false },
      target: {
        "package.json": manifest(),
        ...(root ? { "app/layout.tsx": root } : {}),
        "app/(fr)/layout.tsx": `export default function FrLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="fr">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
        "app/(fr)/page.tsx": `export default function Accueil() {\n  return <h1>Bonjour</h1>;\n}\n`,
        "app/(ja)/doc.tsx": `export function Doc({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="ja">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
        "app/(ja)/layout.tsx": `import { Doc } from "./doc";\n\nexport default function JaLayout({ children }: { children: React.ReactNode }) {\n  return <Doc>{children}</Doc>;\n}\n`,
        "app/(ja)/ja/page.tsx": `export default function Hajime() {\n  return <h1>Konnichiwa</h1>;\n}\n`,
      },
    });
    assert.notEqual(run.status, "succeeded");
    const error = run.steps.find((s) => s.error)?.error ?? run.error ?? "";
    assert.match(error, /app\/\(fr\)\/layout\.tsx/);
    assert.match(error, /app\/\(ja\)\/ja\/page\.tsx/);
    assert.deepEqual(Object.keys(run.changes), []);
  }
});

test("several layouts that render <html> (Next.js's multiple root layouts) stop the run before anything is written, saying why", async () => {
  const document = (name: string, lang: string) => `export default function ${name}({ children }: { children: React.ReactNode }) {
  return (
    <html lang="${lang}">
      <body>{children}</body>
    </html>
  );
}
`;
  for (const root of [`export default function RootLayout(props: { children: React.ReactNode }) {\n  return props.children;\n}\n`, null]) {
    const run = await runWorkflow(WORKFLOW_PATH, {
      host: "quickjs",
      params: { install: false, finalize: false },
      target: {
        "package.json": manifest(),
        ...(root ? { "app/layout.tsx": root } : {}),
        "app/(marketing)/layout.tsx": document("MarketingLayout", "en"),
        "app/(marketing)/page.tsx": `export default function Home() {\n  return <h1>Home</h1>;\n}\n`,
        "app/(shop)/layout.tsx": document("ShopLayout", "fr"),
        "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy(request: Request) { return NextResponse.redirect(new URL("/login", request.url)); }\nexport const config = { matcher: "/cart" };\n`,
        "app/(shop)/cart/page.tsx": `export default function Cart() {\n  return <h1>Cart</h1>;\n}\n`,
      },
    });
    assert.notEqual(run.status, "succeeded");
    const error = run.steps.find((s) => s.error)?.error ?? run.error ?? "";
    assert.match(error, /multiple root layouts/);
    assert.match(error, /app\/\(marketing\)\/layout\.tsx, app\/\(shop\)\/layout\.tsx/);
    assert.deepEqual(Object.keys(run.changes), []);
  }
});

test("a root layout under [locale] stays a layout route, and the root renders the document with its lang", async () => {
  const out = await migrate({
    "app/layout.tsx": null as never,
    "app/page.tsx": null as never,
    "app/[locale]/layout.tsx": `export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <html lang={locale}>
      <body>{children}</body>
    </html>
  );
}
`,
    "app/[locale]/page.tsx": `export default function Home() {\n  return <h1>Home</h1>;\n}\n`,
  });
  assert.match(out["src/routes/__root.tsx"]!, /const \{ locale \} = useParams\(\{ strict: false \}\) as Record<string, string>;\n  return \(\n    <html lang=\{locale\}>/);
  assert.ok(out["src/routes/$locale/route.tsx"]);
  assert.doesNotMatch(out["app/[locale]/layout.tsx"]!, /<html/);
});

// the fixture: /en/blog is in the sitemap; Next.js serves it from [locale]/[...path] with path ["blog"].
test("a catch-all's parent URL no page serves goes to the page Next.js matches it with, its params fixed", async () => {
  const out = await migrate({
    "app/[locale]/[...path]/page.tsx": `export default async function Outer({ params }: { params: Promise<{ locale: string; path: string[] }> }) {\n  const { path } = await params;\n  return <h1>{path.join("/")}</h1>;\n}\n`,
    "app/[locale]/blog/[...path]/page.tsx": `export default async function Blog({ params }: { params: Promise<{ path: string[] }> }) {\n  const { path } = await params;\n  return <h1>{path.join("/")}</h1>;\n}\n`,
    "app/docs/[slug]/page.tsx": `export default async function Doc({ params }: { params: Promise<{ slug: string }> }) {\n  return <h1>{(await params).slug}</h1>;\n}\n`,
    "app/docs/api/[...rest]/page.tsx": `export default function Api() {\n  return <h1>api</h1>;\n}\n`,
    "app/docs/guide/layout.tsx": `export default function Guide({ children }: { children: React.ReactNode }) {\n  return <section>{children}</section>;\n}\n`,
    "app/docs/guide/[...rest]/page.tsx": `export default function Guide() {\n  return <h1>guide</h1>;\n}\n`,
  });
  const blog = out["src/routes/$locale/blog/index.tsx"]!;
  assert.match(blog, /createFileRoute\("\/\$locale\/blog\/"\)/);
  assert.match(blog, /from "\.\.\/\.\.\/\.\.\/\.\.\/app\/\[locale\]\/\[\.\.\.path\]\/page"/);
  assert.match(blog, /\{ \.\.\.nextParams\(data\.params, data\.path, \[\["locale","param",0\]\], "page"\), "path": \["blog"\] \}/);
  assert.doesNotMatch(blog, /_splat/);
  // Planned as a page through boundaries(): it carries the page mark noPageNotFound checks.
  assert.match(blog, /nextToStartPage: true/);
  // A dynamic segment beats a catch-all: /docs/api is [slug] "api".
  assert.match(out["src/routes/docs/api/index.tsx"]!, /app\/docs\/\[slug\]\/page"[\s\S]*"slug": "api" \}/);
  // /docs/guide would render inside guide's layout, which Next.js doesn't: not given [slug]'s page.
  assert.doesNotMatch(out["src/routes/docs/guide/index.tsx"] ?? "", /\[slug\]/);
});

// the fixture's VersionDropdown: redirect() in a Client Component's effect logged `Response` to the console; Next.js logs nothing.
test("Start's client entry is Start's default hydrateRoot, without the console error React logs for a caught redirect() or notFound()", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /start: \{ entry: "start\/next-page-request" \}, client: \{ entry: "start\/client" \}/);
  const client = out["src/start/client.tsx"]!;
  // onCaughtError inline, so hydrateRoot's own option types it (React's ErrorInfo isn't that type under exactOptionalPropertyTypes).
  assert.match(client, /hydrateRoot\(\n {4}document,\n {4}<StrictMode>\n {6}<StartClient \/>\n {4}<\/StrictMode>,\n {4}\{\n(?: {6}\/\/.*\n)? {6}onCaughtError: \(error, errorInfo\) => \{\n/);
  assert.match(client, /if \(isRedirect\(error\) \|\| isNotFound\(error\)\) return;\n {8}console\.error\(error, errorInfo\.componentStack \?\? ""\);/);
});

// The index route at a catch-all's parent URL gets the layouts on the way to that URL; when they
// aren't exactly the page's (a guard in a group around the page, or a layout around the URL only), it isn't written.
test("a catch-all's parent URL whose page has other layouts than the URL isn't given a route, and is flagged", async () => {
  const base = {
    "app/[locale]/blog/[...path]/page.tsx": `export default function Blog() {\n  return <h1>blog</h1>;\n}\n`,
  };
  const guarded = {
    ...base,
    "app/[locale]/(protected)/layout.tsx": `export default function Protected({ children }: { children: React.ReactNode }) {\n  return <>{children}</>;\n}\n`,
    "app/[locale]/(protected)/[...path]/page.tsx": `export default function Secret() {\n  return <h1>SECRET</h1>;\n}\n`,
  };
  const mirror = {
    ...base,
    "app/[locale]/[...path]/page.tsx": `export default function Outer() {\n  return <h1>outer</h1>;\n}\n`,
    "app/[locale]/blog/layout.tsx": `export default function BlogLayout({ children }: { children: React.ReactNode }) {\n  return <section>{children}</section>;\n}\n`,
  };
  for (const [files, why] of [
    [guarded, /\/\$locale\/blog is app\/\[locale\]\/\(protected\)\/\[\.\.\.path\]\/page\.tsx with path fixed on Next\.js[^]*app\/\[locale\]\/\(protected\)\/layout\.tsx only around the page/],
    [mirror, /app\/\[locale\]\/blog\/layout\.tsx only around the URL/],
  ] as const) {
    const out = await migrate(files);
    assert.doesNotMatch(out["src/routes/$locale/blog/index.tsx"] ?? "", /SECRET|Outer|\[\.\.\.path\]\/page/);
    const { flagged } = await outputOf(files);
    assert.match(flagged.find((f) => f.file === "app/[locale]/blog/[...path]/page.tsx")?.why ?? "", why);
  }
});

// The raised per-directory limit is flagged, and capped so it stays within the 5,000-file total.
test("a read directory over 256 files raises the runtime-file limit, flagged; past 2,500 files it stays 256 and the flag says the build stops", async () => {
  const page = `import { readFile } from "node:fs/promises";\nimport { join } from "node:path";\nexport default async function Post({ params }: { params: Promise<{ slug: string }> }) {\n  return <pre>{await readFile(join(process.cwd(), "content", \`\${(await params).slug}.md\`), "utf8")}</pre>;\n}\n`;
  const app = (count: number) => {
    const files: Record<string, string> = { "app/posts/[slug]/page.tsx": page };
    for (let i = 0; i < count; i++) files[`content/p${i}.md`] = `post ${i}`;
    return files;
  };
  const raised = app(300);
  assert.match((await migrate(raised))["vite.config.ts"]!, /maxFilesPerDirectory: 768,/);
  const raisedFlag = (await outputOf(raised)).flagged.find((f) => f.file === "vite.config.ts")?.why ?? "";
  assert.match(raisedFlag, /content\/ holds 300 matching files, over the default of 256 per directory, so runtimeFiles\.maxFilesPerDirectory is 768/);
  const capped = app(2501);
  assert.match((await migrate(capped))["vite.config.ts"]!, /maxFilesPerDirectory: 256,/);
  const cappedFlag = (await outputOf(capped)).flagged.find((f) => f.file === "vite.config.ts")?.why ?? "";
  assert.match(cappedFlag, /content\/ holds 2501 matching files, more than the 2500 [^]*stays 256 and vite build stops on that directory/);
});

test("vite.config loads the .env files before next.config's imports run", async () => {
  const out = await migrate({ "next.config.ts": `import "./env";\nexport default {};\n`, "env.ts": "export {};\n" });
  assert.match(out["vite.config.ts"]!, /^\/\/ Written by[^\n]*\n\/\/[^\n]*\nimport "\.\/src\/start\/load-env";\n/);
});

async function migrateSpreadConfig(files: Record<string, string>) {
  const run = await runFixture(fixtureApp(files));
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error);
  const config = run.changes["app.config.ts"];
  assert.ok(config);
  const { flagged } = run.output as Awaited<ReturnType<typeof outputOf>>;
  return { config, flagged, changes: run.changes };
}

const configModule = (text: string) => `data:text/javascript,${encodeURIComponent(text)}`;

async function evaluateSpreadConfig(config: string, platform?: string): Promise<{
  basePath?: string; trailingSlash?: boolean; reactStrictMode?: boolean;
  redirects?: () => Promise<unknown>; headers?: () => Promise<unknown>;
}> {
  const js = stripTypeScriptTypes(config);
  // Link the fixture's real module, not a substitute for the projected options.
  return (await import(configModule(platform === undefined ? js : js.replace(
    /(["'])\.\/platform\.mjs\1/g, JSON.stringify(configModule(platform)),
  )))).default;
}

test("readable local and imported config spreads keep their members in last-write order", async () => {
  const app = {
    "next.config.mjs": `import platform from "./platform.mjs";
const site = { basePath: "/docs", trailingSlash: false, async redirects() { return []; } };
export default { ...site, ...platform, basePath: "/latest" };
`,
    "platform.mjs": `export default { trailingSlash: true };\n`,
  };
  const { config, flagged } = await migrateSpreadConfig(app);
  assert.match(config, /basePath: "\/latest"/);
  assert.match(config, /async redirects\(\)/);
  assert.doesNotMatch(config, /\.\.\.platform/);
  assert.deepEqual(flagged.filter(flag => /\.\.\.(?:platform|site)\b/.test(flag.why)), []);
  const value = await evaluateSpreadConfig(config, app["platform.mjs"]);
  assert.deepEqual({ ...value, redirects: await value.redirects!() }, {
    basePath: "/latest", trailingSlash: true, redirects: [],
  });
});

test("a readable imported config replaces an earlier key but yields to an explicit later key", async () => {
  const app = {
    "next.config.mjs": `import platform from "./platform.mjs";
const local = { basePath: "/a", reactStrictMode: false };
export default { ...local, ...platform, reactStrictMode: true };`,
    "platform.mjs": `export default { basePath: "/b", reactStrictMode: false };`,
  };
  const { config, flagged } = await migrateSpreadConfig(app);
  assert.doesNotMatch(config, /\.\.\.platform/);
  assert.deepEqual(flagged.filter(flag => /\.\.\.(?:platform|local)\b/.test(flag.why)), []);
  assert.deepEqual(await evaluateSpreadConfig(config, app["platform.mjs"]), {
    basePath: "/b", reactStrictMode: true,
  });
});

test("an unread imported config keeps visible fallbacks and warns about security headers and login redirects", async () => {
  const privacyMarker = "fixture-private-header-value";
  const headers = [{ source: "/account", headers: [{ key: "Cache-Control", value: "private, no-store" }] }];
  const { config, flagged, changes } = await migrateSpreadConfig({
    "next.config.mjs": `import platform from "./platform.mjs";
const site = { basePath: "/docs", async redirects() { return []; }, async headers() { return ${JSON.stringify(headers)}; } };
export default { ...site, ...platform, basePath: "/latest" };`,
    "platform.mjs": `const load = value => ({ headers: async () => [{ source: "/account", headers: [{ key: "X-Test", value }] }] });
export default load("${privacyMarker}");`,
  });
  assert.match(config, /settings below may have been replaced/);
  assert.doesNotMatch(config, /\.\.\.platform|["']\.\/platform\.mjs["']/);
  const value = await evaluateSpreadConfig(config);
  assert.deepEqual({ ...value, redirects: await value.redirects!(), headers: await value.headers!() }, {
    basePath: "/latest", redirects: [], headers,
  });

  assert.deepEqual(flagged.filter(flag => flag.why.includes("...site")), []);
  const spread = flagged.find(flag => flag.file === "next.config.mjs" && flag.why.startsWith("Unread next.config spread (...platform):"));
  assert.ok(spread);
  assert.equal(spread.line, 3);
  assert.match(spread.why, /The visible headers, redirects values are unproven\./);
  assert.match(spread.why, /Security headers may be missing or wrong\. Login redirects may be missing or wrong\./);
  assert.match(spread.why, /compare headers, redirects, rewrites and basePath in \.next\/routes-manifest\.json with app\.config\.ts/);
  const json = changes["src/start/report.json"]!;
  assert.match(json, /Compare security and privacy headers on errors/);
  for (const text of [JSON.stringify(flagged), json, changes["src/start/REPORT.md"]!]) {
    assert.match(text, /Security headers may be missing or wrong\. Login redirects may be missing or wrong\./);
    assert.doesNotMatch(text, new RegExp(privacyMarker), "an unread config's values must not leak into diagnostics");
  }
});

test("an unread Next config spread with known possible keys warns about only the options it could override", async () => {
  const { config, flagged } = await migrateSpreadConfig({
    "next.config.mjs": `const local = { basePath: "/a", reactStrictMode: false };
const platform = process.env.PLATFORM
  ? { basePath: "/b", reactStrictMode: false }
  : { basePath: "/c", reactStrictMode: false };
export default { ...local, ...platform, reactStrictMode: true };`,
  });
  assert.doesNotMatch(config, /\.\.\.platform|process\.env\.PLATFORM/);
  assert.deepEqual(await evaluateSpreadConfig(config), { basePath: "/a", reactStrictMode: true });
  const spread = flagged.find(flag => flag.file === "next.config.mjs" && flag.why.startsWith("Unread next.config spread (...platform):"));
  assert.ok(spread);
  assert.equal(spread.line, 5);
  assert.match(spread.why, /not evaluated; it may set or replace basePath\. The visible basePath values are unproven\./);
  assert.doesNotMatch(spread.why, /reactStrictMode|Security headers|Login redirects/);
});

test("literal, conditional and opaque static exports stop before dropping generated routes", async () => {
  for (const value of [`"export"`, `process.env.STATIC ? undefined : "export"`, "process.env.BUILD_OUTPUT"]) {
    const result = await runFixture(fixtureApp({
      "next.config.mjs": `const base = {\n  output: ${value},\n};\nexport default { ...base };\n`,
      "app/[slug]/page.tsx": `export function generateStaticParams() { return [{ slug: "docs" }]; }\nexport default function Page() { return <p>Docs</p>; }\n`,
    }));
    assert.notEqual(result.status, "succeeded");
    assert.match(JSON.stringify(result.steps), /next\.config\.mjs:2: output may be.*Static parameter routes to verify: app\/\[slug\]\/page\.tsx/);
    assert.deepEqual(result.changes, {});
  }
  const standalone = await outputOf({ "next.config.mjs": `export default { output: process.env.SELF_HOSTED ? 'standalone' : undefined };` });
  assert.ok(!standalone.flagged.some(flag => /static export/.test(flag.why)));
});

test("server output migrates a direct env ternary; a named condition needs explicit confirmation", async () => {
  for (const [condition, extra] of [
    ['process.env.STATIC === "true"', {}],
    ["STATIC", { "configuration.mjs": 'export const STATIC = process.env.STATIC === "true";' }],
  ] as const) {
    const named = condition === "STATIC";
    const target = fixtureApp({
      ...extra,
      "next.config.mjs": (named ? 'import { STATIC } from "./configuration.mjs";\n' : "") +
        `export default { output: ${condition} ? "export" : undefined };`,
    });
    if (named) {
      const unconfirmed = await runFixture(target);
      assert.notEqual(unconfirmed.status, "succeeded");
      assert.deepEqual(unconfirmed.changes, {});
    }
    const result = await runFixture(target, { params: { install: false, finalize: false, ...(named ? { confirmServerOutput: true } : {}) } });
    assert.equal(result.status, "succeeded", JSON.stringify(result.steps));
    assert.match(result.changes["app.config.ts"] ?? "", /output: .* "export" : undefined/);
    const allowed = result.changes["vite.config.ts"] ?? "";
    const guard = allowed.match(/if \(\(appConfig as.*?\n}\n/s)?.[0];
    assert.ok(guard);
    const evaluatedGuard = new Function("appConfig", stripTypeScriptTypes(guard));
    evaluatedGuard({ output: undefined });
    assert.throws(() => evaluatedGuard({ output: "export" }), /output evaluated to "export"/);
    assert.match(JSON.stringify(result.output), /only the server branch of conditional output was migrated/);
  }
});

test("private Next API imports in tests are flagged unchanged with path and line", async () => {
  const path = "__tests__/unit/app/api/utils.test.ts";
  const source = `// Keep review locations independent of generated files.
import { getRouteMatcher } from "next/dist/shared/lib/router/utils/route-matcher";
import { getRouteRegex } from "next/dist/shared/lib/router/utils/route-regex";
export const helpers = [getRouteMatcher, getRouteRegex];
`;
  const result = await runFixture(fixtureApp({ [path]: source }));
  assert.equal(result.status, "succeeded");
  assert.equal(result.changes[path], undefined);
  const flags = (result.output as { flagged: { file: string; line?: number; why: string }[] }).flagged.filter(flag => flag.file === path);
  assert.deepEqual(flags.map(flag => [flag.line, flag.why.split(" ")[0]]), [
    [2, "next/dist/shared/lib/router/utils/route-matcher"],
    [3, "next/dist/shared/lib/router/utils/route-regex"],
  ]);
  assert.ok(result.steps.some(step => JSON.stringify(step).includes("Show unmigrated static exports and private Next imports")));
});

test("a name a dependency doesn't export is shimmed in vite dev's dependency optimizer as in the build", async () => {
  // the fixture: @lexical/utils 0.44 imports names lexical 0.41 (pinned by an override) lacks; the
  // build shimmed them, and vite dev's optimizer failed and stopped the server.
  const out = await migrate({});
  const config = out["vite.config.ts"]!;
  assert.match(config, /\n {2}build: \{ rolldownOptions: \{ shimMissingExports: true \} \},/);
  assert.match(config, /\n {2}optimizeDeps: \{ rolldownOptions: \{ shimMissingExports: true, plugins: \[optionalRequiresInDeps\(\)\] \} \},/);
  assert.match(config, /import \{ lazyRequireExternals, optionalRequiresInDeps \} from "\.\/src\/start\/server-externals";/);
});

test("the code it writes has no non-null assertions, which apps' lint configs (no-non-null-assertion) reject", async () => {
  // the fixture lints with oxlint's no-non-null-assertion; vite.config's jsxInJs plugin had id.split("?")[0]!.
  const ts = (await import("typescript")).default;
  const out = await migrate({
    "app/page.tsx": `import Widget from "./widget.js";\nexport default function Home() {\n  return <Widget />;\n}\n`,
    "app/widget.js": `export default function Widget() {\n  return <p>hi</p>;\n}\n`,
  });
  assert.match(out["vite.config.ts"]!, /jsxInJs\(\)/);
  const found: string[] = [];
  for (const [file, text] of Object.entries(out)) {
    if (!text || !/\.(m|c)?tsx?$/.test(file)) continue;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: import("typescript").Node): void => {
      if (ts.isNonNullExpression(node)) found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.getText()}`);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(found, []);
});

test("a synchronous page renders as an element, so the hooks it calls run inside React", async () => {
  const out = await migrate({ "app/about/page.tsx": `export default function About() {\n  return <h1>About</h1>;\n}\n` });
  assert.match(out["src/routes/about/index.tsx"]!, /const page = <Page \/>;/);
});

test("an async page is awaited in the loader, so its notFound() and redirect() reach TanStack", async () => {
  const out = await migrate({ "app/about/page.tsx": `export default async function About() {\n  return <h1>About</h1>;\n}\n` });
  assert.match(out["src/routes/about/index.tsx"]!, /const page = await settle\(Page\(\)\);/);
});

test("props for a page whose props type the workflow can't read are cast to that type", async () => {
  const out = await migrate({
    "app/[slug]/page.tsx": `type Props = { params: Promise<{ slug: string }> };\n\nexport default async function Post(props: Props) {\n  const { slug } = await props.params;\n  return <h1>{slug}</h1>;\n}\n`,
  });
  assert.match(out["src/routes/$slug/index.tsx"]!, /Page\(\(\{ params: [^\n]*searchParams: [^\n]* as Props\)\)/);
});

test("layouts receive params even when they destructure only children from a named props type", async () => {
  const layout = `import type { ReactNode } from "react";
interface LayoutProps { children: ReactNode; params: Promise<{ lang: string }> }
export default function Layout({ children }: LayoutProps) { return <main>{children}</main>; }
`;
  const out = await migrate({
    "app/[lang]/server/layout.tsx": layout,
    "app/[lang]/server/page.tsx": `export default function Page() { return <h1>Server</h1>; }\n`,
    "app/[lang]/client/layout.tsx": `"use client";\n${layout}`,
    "app/[lang]/client/page.tsx": `export default function Page() { return <h1>Client</h1>; }\n`,
  });
  assert.match(out["src/routes/$lang/server/route.tsx"]!, /Layout\(\{ params: syncable\(nextParams\(data\.params, data\.path, \[\["lang","param",0\]\], "page"\)\).*children: props\.children/);
  assert.match(out["src/routes/$lang/client/route.tsx"]!, /params: syncable\(nextParams\(data\.params, data\.path, \[\["lang","param",0\]\], "page"\)\)/);
});

test("a layout that types only children and a handler that narrows params still receive raw route props", async () => {
  const out = await migrate({
    "app/[lang]/layout.tsx": `import type { ReactNode } from "react";\nexport default function Layout({ children }: { children: ReactNode }) { return <main>{children}</main>; }\n`,
    "app/[lang]/file/[format]/route.ts": `export function GET(_request: Request, { params }: { params: Promise<{ format: "png" | "jpg" }> }) { return new Response(String(params)); }\n`,
  });
  assert.match(out["src/routes/$lang/route.tsx"]!, /Layout\(\{ params: syncable[^;\n]+children: props\.children \} as Props\)/);
  assert.match(out["src/routes/$lang/file/$format/route.ts"]!, /params: syncable[^;\n]+as unknown as Parameters<typeof GET>\[1\]/);
});

test("a page's narrow params annotation does not constrain the actual params passed by the router", async () => {
  const out = await migrate({
    "app/[lang]/error/page.tsx": `export default async function ErrorPage({ params }: { params: Promise<{ error: string }> }) { return <p>{(await params).error}</p>; }\n`,
  });
  assert.match(out["src/routes/$lang/error/index.tsx"]!, /params: syncable\([^\n]+ as unknown as Props\["params"\]/);
});

test("a narrow Promise searchParams annotation keeps the raw query and avoids TS2352", async () => {
  const out = await migrate({
    "app/search/page.tsx": `type Props = { searchParams: Promise<{ q: string }> };
export default async function Page({ searchParams }: Props) {
  return <h1>{(await searchParams).q}</h1>;
}`,
  });
  const route = out["src/routes/search/index.tsx"]!;
  // Next never validated q against the annotation; keep the same runtime object,
  // with an explicit type boundary from Start's Record<string, unknown>.
  assert.match(route, /searchParams: syncable\(data\.search\) as unknown as Props\["searchParams"\]/);
  assert.match(route, /loaderDeps: \(\{ search \}\) => \(\{ search \}\)/);
});

test("the root provides the default viewport when no viewport is exported", async () => {
  const out = await migrate({});
  const root = out["src/routes/__root.tsx"]!;
  assert.match(root, /entry\.name === "viewport"\) \? \[\] : \[DEFAULT_VIEWPORT\]/);
  assert.match(out["src/start/metadata.ts"]!, /DEFAULT_VIEWPORT = \{ name: "viewport", content: "width=device-width, initial-scale=1" \}/);
});

test("tsconfig's node10 module resolution becomes bundler, which reads Start's package exports", async () => {
  const out = await migrate({ "tsconfig.json": `{ "compilerOptions": { "module": "esnext", "moduleResolution": "node" } }\n` });
  assert.equal(JSON.parse(out["tsconfig.json"]!).compilerOptions.moduleResolution, "bundler");
});

test("an error page that takes only reset still gets the error, without a type error", async () => {
  const out = await migrate({ "app/error.tsx": `"use client";\nexport default function Error({ reset }: { reset: () => void }) {\n  return <button onClick={reset}>retry</button>;\n}\n` });
  const route = out["src/routes/index.tsx"]!;
  assert.match(route, /errorComponent: function RetryableRouteError\(\{ error, reset \}\)/);
  // createElement, not JSX: an error.tsx with no props, or only some, typechecks in the app (TS2559 with JSX).
  assert.match(route, /const props = \{ error: error as Error & \{ digest\?: string \}, reset, retry, unstable_retry: retry \}; return <NavigationError error=\{error\} fallback=\{createElement\(RouteError, props\)\} \/>;/);
  assert.match(route, /import \{[^}]*\bcreateElement\b[^}]*\} from "react";/);
});

test("a boundary with an async JSX descendant falls back to a safe default and reports why", async () => {
  const app = {
    "app/not-found.tsx": `import { Outer } from "../components/outer";\nexport default function Missing() { return <Outer />; }\n`,
    "app/news/not-found.tsx": `export { default } from "../not-found";\n`,
    "app/news/page.tsx": `export default function News() { return <h1>News</h1>; }\n`,
    "components/outer.tsx": `import { Inner as Child } from "./inner";\nexport function Outer() { return <Child />; }\n`,
    "components/inner.tsx": `export async function Inner() { return <h1>Missing</h1>; }\n`,
  };
  const out = await migrate(app);
  assert.match(out["src/routes/__root.tsx"]!, /import NotFound from "\.\.\/start\/default-not-found"/);
  assert.doesNotMatch(out["src/routes/news/index.tsx"]!, /import NotFound|notFoundComponent/);
  const result = await outputOf(app);
  for (const file of ["app/not-found.tsx", "app/news/not-found.tsx"]) {
    assert.ok(result.flagged.some(flag => flag.file === file && /renders async component Inner/.test(flag.why)));
  }
  assert.ok(result.flagged.some(flag => flag.file === "app/not-found.tsx" && /default 404 page is used instead/.test(flag.why)));
});

test("a synchronous boundary that reaches a server-only import names the affected route and falls back", async () => {
  const app = {
    "app/news/not-found.tsx": `import { Message } from "../../lib/message"; export default function Missing() { return <Message />; }`,
    "app/news/page.tsx": `export default function News() { return <h1>News</h1>; }`,
    "app/news/archive/page.tsx": `export default function Archive() { return <h1>Archive</h1>; }`,
    "lib/message.tsx": `export { Message } from "./read";`,
    "lib/read.tsx": `import { readFileSync } from "node:fs"; export function Message() { return <p>{readFileSync("data.txt", "utf8")}</p>; }`,
    "app/safe/not-found.tsx": `import type { Stats } from "node:fs"; export default function Missing() { return <p>Missing</p>; }`,
    "app/safe/page.tsx": `export default function Safe() { return <p>Safe</p>; }`,
  };
  const out = await migrate(app);
  assert.doesNotMatch(out["src/routes/news/index.tsx"]!, /notFoundComponent/);
  assert.match(out["src/routes/safe/index.tsx"]!, /notFoundComponent/);
  const result = await outputOf(app);
  const flag = result.flagged.find(entry => entry.file === "app/news/not-found.tsx");
  assert.ok(flag && /lib\/read\.tsx.*node:fs/.test(flag.why));
  assert.match(flag.why, /affected routes: \/news\/, \/news\/archive\//);
});

test("loader notFound renders a server boundary and throws with its data on the router side of RPC", async () => {
  const out = await migrate({
    "app/story/not-found.tsx": `import "server-only"; export default async function Missing() { return <p>Custom missing story</p>; }`,
    "app/story/page.tsx": `import { notFound } from "next/navigation"; export default async function Story() { notFound(); }`,
  });
  const route = out["src/routes/story/index.tsx"]!;
  assert.match(route, /if \(!isNotFound\(error\)\) throw error;/);
  assert.match(route, /missing: true as const, page: await renderServerComponent\(<Missing \/>\)/);
  assert.match(route, /throw notFound\(\{ data: \{ missingView: .+\.page \}, routeId: "\/story\/" \}\)/);
  assert.match(route, /notFoundComponent: \(\{ data \}\) => \(data as \{ missingView\?: ReactNode \} \| undefined\)\?\.missingView/);
});

test("tsconfig's ES5 target becomes ES2017, which the support modules' syntax needs", async () => {
  const out = await migrate({ "tsconfig.json": `{ "compilerOptions": { "target": "es5" } }\n` });
  assert.equal(JSON.parse(out["tsconfig.json"]!).compilerOptions.target, "ES2017");
});

test("a next.config const read only through a spread stays in app.config, and one read nowhere goes", async () => {
  // the fixture's apps/website: redirects: async () => [...appProductRedirects, ...staticContentRedirects].
  const out = await migrate({
    "next.config.ts": `const productRedirects = [{ source: "/old", destination: "/new", permanent: true }];
const frameAncestors = process.env.PREVIEW_URL ? [process.env.PREVIEW_URL] : [];
const unused = { a: 1 };
const config = {
  redirects: async () => [...productRedirects],
  headers: async () => [{ source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: ["frame-ancestors 'self'", ...frameAncestors].join(" ") }] }],
};
export default config;
`,
  });
  const app = out["app.config.ts"]!;
  assert.match(app, /const productRedirects = /);
  assert.match(app, /const frameAncestors = /);
  assert.doesNotMatch(app, /const unused/);
});

test("an import or const app.config no longer uses goes, though a string or comment names it or its type holds ';'", async () => {
  // apps/website: images.remotePatterns goes, leaving baseRemotePatterns (typed) unused; path's only
  // other mention was a redirect's "/:path*".
  const out = await migrate({
    "next.config.ts": `import path from "path";

const baseRemotePatterns: Array<{ protocol: "https"; hostname: string }> = [{ protocol: "https", hostname: "example.com" }];
// path and baseRemotePatterns are named here too
const dirname = path.dirname("/x");
const config = {
  images: { remotePatterns: baseRemotePatterns },
  redirects: async () => [{ source: "/docs/:path*", destination: \`/new/\${"x"}/:path*\`, permanent: true }],
};
export default config;
`,
  });
  const app = out["app.config.ts"]!;
  assert.doesNotMatch(app, /import path|baseRemotePatterns: Array|const dirname/);
  assert.match(app, /source: "\/docs\/:path\*"/);
});

test("app.config pruning reads the syntax tree: a regex with /* in it isn't a comment, and an initializer that may have side effects stays", async () => {
  // The text scanner took /* in the regex for a block comment, dropped
  // both consts, and left redirects() reading rule.
  const out = await migrate({
    "next.config.ts": `const marker = "/kept";
const rule = /[/*]/.test("x") ? "/unused" : marker;
const registered = registerSomething();
const unusedPure = { a: [1, "two"], b: \`t\${marker}\` };
function registerSomething() { return 1; }
const config = {
  redirects: async () => [{ source: rule, destination: "/", permanent: false }],
};
export default config;
`,
  });
  const app = out["app.config.ts"]!;
  assert.match(app, /const marker = "\/kept";/);
  assert.match(app, /const rule = \/\[\/\*\]\/\.test\("x"\) \? "\/unused" : marker;/);
  assert.match(app, /const registered = registerSomething\(\);/);
  assert.doesNotMatch(app, /unusedPure/);
});

test("app.config pruning drops a root path that only a dropped option used: fileURLToPath(new URL(...)) runs nothing", async () => {
  // the fixture: `const monorepoRoot = fileURLToPath(new URL("../..", import.meta.url))` fed turbopack.root, which
  // the migration drops; the const stayed and the app's lint (no-unused-vars) failed.
  const out = await migrate({
    "next.config.ts": `import { fileURLToPath } from "node:url";
const monorepoRoot = fileURLToPath(new URL("../..", import.meta.url));
const registered = new Registry();
class Registry {}
export default { reactStrictMode: true, turbopack: { root: monorepoRoot } };
`,
  });
  const app = out["app.config.ts"]!;
  assert.doesNotMatch(app, /monorepoRoot/);
  assert.doesNotMatch(app, /fileURLToPath/);
  // Any other constructor may run code: kept.
  assert.match(app, /const registered = new Registry\(\);/);
});

test("app.config pruning keeps an unused read that may run a getter, so loading the config runs what next.config ran", async () => {
  // A property read counted as pure, so a getter Next.js ran when it loaded the
  // config didn't run after migration.
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { pathToFileURL } = await import("node:url");
  const files = {
    "next.config.mjs": `import { settings } from "./settings.mjs";
const counter = { get hit() { globalThis.__getterRuns = (globalThis.__getterRuns ?? 0) + 1; return 1; } };
const unusedRead = counter.hit;
const unusedImported = settings.load;
const unusedSpread = { ...counter };
const unusedEnv = process.env.UNUSED_FLAG ?? "x";
const unusedMeta = import.meta.url;
export default { reactStrictMode: true };
`,
    "settings.mjs": `export const settings = { get load() { globalThis.__getterRuns = (globalThis.__getterRuns ?? 0) + 1; return 1; } };\n`,
  };
  const out = await migrate(files);
  const runs = async (name: string, text: string) => {
    const dir = mkdtempSync(join(tmpdir(), "config-getters-"));
    writeFileSync(join(dir, "settings.mjs"), files["settings.mjs"]);
    writeFileSync(join(dir, name), text);
    const state = globalThis as { __getterRuns?: number };
    state.__getterRuns = 0;
    await import(pathToFileURL(join(dir, name)).href);
    return state.__getterRuns;
  };
  assert.equal(await runs("app.config.ts", out["app.config.ts"]!), await runs("next.config.mjs", files["next.config.mjs"]));
  assert.equal(await runs("next.config.mjs", files["next.config.mjs"]), 3);
  // Reads of process.env and import.meta run nothing: those consts still go.
  assert.doesNotMatch(out["app.config.ts"]!, /unusedEnv|unusedMeta/);
});

// @next/mdx as installed: its code (16.2.0) never mentions pageExtensions, so wrapping the config in it leaves them as
// written; not installed, the migration would assume them and flag that.
const installedNextMdx = {
  "node_modules/@next/mdx/package.json": JSON.stringify({ name: "@next/mdx", version: "16.2.0", main: "index.js" }),
  "node_modules/@next/mdx/index.js": "module.exports = (options = {}) => (nextConfig = {}) => ({ ...nextConfig, webpack(config) { return config; } });\n",
};

test("@next/mdx options that use next.config's own bindings carry them into vite.config, and a page.mdx it compiles isn't flagged", async () => {
  // A local plugin function, a local options object and an imported extension came
  // out as undefined names in vite.config.ts, unflagged; the routed page.mdx got the unknown-compiler flag.
  const ts = (await import("typescript")).default;
  const unknownNames = (text: string) => {
    const file = "vite.config.ts";
    const host = ts.createCompilerHost({ noEmit: true, allowJs: true });
    const getSourceFile = host.getSourceFile;
    host.getSourceFile = (name, language) => (name === file ? ts.createSourceFile(file, text, language) : getSourceFile.call(host, name, language));
    const program = ts.createProgram([file], { noEmit: true, types: [], noLib: false }, host);
    return program.getSemanticDiagnostics(program.getSourceFile(file)).filter((d) => d.code === 2304 || d.code === 2552)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  };
  const files = {
    "next.config.mjs": `import createMDX from "@next/mdx";
import { mdxExtension } from "./mdx-extension.mjs";
import remarkGfm from "remark-gfm";

function remarkLocal() { return (tree) => tree; }
const theme = "github-dark";
const prettyOptions = { theme, keepBackground: false };
const withMDX = createMDX({
  extension: mdxExtension,
  options: {
    remarkPlugins: [remarkGfm, remarkLocal],
    rehypePlugins: [["rehype-pretty-code", prettyOptions]],
  },
});
export default withMDX({ pageExtensions: ["ts", "tsx", "mdx"] });
`,
    "mdx-extension.mjs": `export const mdxExtension = /\\.mdx?$/;\n`,
    "app/docs/page.mdx": `# Docs\n\nHello.\n`,
    ...installedNextMdx,
  };
  const out = await migrate(files);
  const vite = out["vite.config.ts"]!;
  assert.deepEqual(unknownNames(vite), []);
  assert.match(vite, /import \{ mdxExtension \} from "\.\/mdx-extension\.mjs";/);
  assert.match(vite, /function remarkLocal\(\)[\s\S]*const theme = "github-dark";[\s\S]*const prettyOptions = \{ theme, keepBackground: false \};[\s\S]*include: mdxExtension/);
  const { flagged } = await outputOf(files);
  assert.deepEqual(flagged.filter((f) => /@next\/mdx/.test(f.why) && !/pageExtensions couldn't be read/.test(f.why)), []);
  assert.ok(flagged.some((f) => /@next\/mdx.*pageExtensions couldn't be read/.test(f.why)));
  assert.match(out["src/routes/docs/index.tsx"]!, /\/page\.mdx/);
  // An extension that isn't a regex literal: which files it matches isn't known here, so page.mdx keeps its flag.
  assert.ok(flagged.some((f) => f.file === "app/docs/page.mdx" && /compiler output is unknown/.test(f.why)));
  // A literal extension that matches it: the plugin compiles page.mdx, so it isn't flagged.
  const literal = { ...files, "next.config.mjs": files["next.config.mjs"].replace(/import \{ mdxExtension \} from "\.\/mdx-extension\.mjs";\n/, "").replace("extension: mdxExtension", "extension: /\\.mdx?$/") };
  assert.deepEqual((await outputOf(literal)).flagged.filter((f) => f.file === "app/docs/page.mdx"), []);

  // What vite.config.ts can't evaluate as next.config did isn't carried: flagged, with the commented stub,
  // and no undefined name. a bare `phase`, and a declaration changed before createMDX().
  const refusedFor = async (config: Record<string, string>, why: RegExp) => {
    const out = await migrate(config);
    assert.deepEqual(unknownNames(out["vite.config.ts"]!), [], String(why));
    assert.match(out["vite.config.ts"]!, /\/\/ next\.config's @next\/mdx options weren't converted/, String(why));
    const flag = (await outputOf(config)).flagged.find((f) => /@next\/mdx's options aren't converted/.test(f.why));
    assert.match(flag?.why ?? "", why);
  };
  await refusedFor({
    "next.config.mjs": `import createMDX from "@next/mdx";
export default (phase) => {
  const withMDX = createMDX({ options: { remarkPlugins: [], rehypePlugins: [["rehype-pretty-code", { keepBackground: phase === "phase-development-server" }]] } });
  return withMDX({});
};
`,
  }, /the options use phase, which isn't an import or a top-level declaration/);
  await refusedFor({
    "next.config.mjs": `import createMDX from "@next/mdx";
const prettyOptions = { theme: "github-dark" };
prettyOptions.theme = "github-light";
const withMDX = createMDX({ options: { rehypePlugins: [["rehype-pretty-code", prettyOptions]] } });
export default withMDX({});
`,
  }, /the options use prettyOptions, which another statement of next\.config also uses/);
  await refusedFor({
    "next.config.mjs": `import createMDX from "@next/mdx";
const withMDX = createMDX({ options: { rehypePlugins: [["rehype-pretty-code", { theme: process.env.CODE_THEME }]] } });
export default withMDX({});
`,
  }, /process\.env/);
  await refusedFor({
    "next.config.mjs": `import createMDX from "@next/mdx";
const remarkLocal = require("./remark-local.cjs");
const withMDX = createMDX({ options: { remarkPlugins: [remarkLocal] } });
export default withMDX({});
`,
  }, /the options use remarkLocal, whose declaration uses CommonJS/);
  // A CommonJS next.config: @next/mdx is required, not imported. Nothing is converted, and it is flagged.
  const commonJs = {
    "next.config.js": `const withMDX = require("@next/mdx")({ options: { remarkPlugins: [require("remark-gfm")] } });
module.exports = withMDX({ pageExtensions: ["ts", "tsx", "mdx"] });
`,
  };
  const commonJsOut = await migrate(commonJs);
  for (const file of Object.keys(commonJsOut).filter((f) => /^vite\.config\.m?ts$/.test(f))) {
    assert.deepEqual(unknownNames(commonJsOut[file]!), [], file);
    assert.doesNotMatch(commonJsOut[file]!, /^(?!\s*\/\/).*\.\.\.mdx\(/m, file);
    assert.match(commonJsOut[file]!, /\/\/ next\.config's @next\/mdx options weren't converted \(next\.config requires @next\/mdx/, file);
  }
  assert.ok((await outputOf(commonJs)).flagged.some((f) => /withMDX|@next\/mdx/.test(f.why)), "flagged");
});

test("@next/mdx becomes @mdx-js/rollup in vite.config with the same plugins, its imports and mdx-components as provider", async () => {
  // apps/website's next.config: plugin names as strings, a [name, options] tuple whose options use an import.
  const out = await migrate({
    "next.config.ts": `import createMDX from "@next/mdx";
import { darkTheme } from "./theme";

const withMDX = createMDX({
  extension: /\\.mdx?$/,
  options: {
    remarkPlugins: ["remark-gfm", ["remark-mdx-frontmatter", { name: "frontmatter" }]],
    rehypePlugins: ["rehype-slug", ["rehype-pretty-code", { theme: darkTheme, keepBackground: false }]],
  },
});

export default withMDX({ reactStrictMode: true });
`,
    "theme.ts": `export const darkTheme = { name: "dark" };\n`,
    "mdx-components.tsx": `export function useMDXComponents(components: Record<string, unknown>) {\n  return components;\n}\n`,
  });
  const config = out["vite.config.ts"]!;
  assert.match(config, /import mdx from "@mdx-js\/rollup";/);
  assert.match(config, /import mdxRemarkGfm from "remark-gfm";/);
  assert.match(config, /import mdxRemarkMdxFrontmatter from "remark-mdx-frontmatter";/);
  assert.match(config, /import mdxRehypePrettyCode from "rehype-pretty-code";/);
  assert.match(config, /import \{ darkTheme \} from "\.\/theme";/);
  assert.match(config, /\{ enforce: "pre", \.\.\.mdx\(\{ remarkPlugins: \[mdxRemarkGfm, \[mdxRemarkMdxFrontmatter, \{ name: "frontmatter" \}\]\], rehypePlugins: \[mdxRehypeSlug, \[mdxRehypePrettyCode, \{ theme: darkTheme, keepBackground: false \}\]\], include: \/\\\.mdx\?\$\/, providerImportSource: fileURLToPath\(new URL\("\.\/mdx-components\.tsx", import\.meta\.url\)\) \}\) \}/);
  assert.match(JSON.parse(out["package.json"]!).devDependencies["@mdx-js/rollup"], /^\^3/);
  const { dropped, flagged } = await outputOf({ "next.config.ts": `import createMDX from "@next/mdx";\nconst withMDX = createMDX({});\nexport default withMDX({});\n`, ...installedNextMdx });
  assert.match(dropped.find((d) => d.key === "withMDX")!.why, /converted/);
  assert.equal(flagged.filter((f) => /mdx/i.test(f.why) && !/pageExtensions couldn't be read/.test(f.why)).length, 0);
});

test("@next/mdx options built at runtime are flagged, with a commented @mdx-js/rollup stub in vite.config", async () => {
  const next = `import createMDX from "@next/mdx";
import { plugins } from "./mdx-plugins";

const withMDX = createMDX({ options: { remarkPlugins: plugins() } });
export default withMDX({});
`;
  const files = { "next.config.ts": next, "mdx-plugins.ts": "export const plugins = () => [];\n" };
  const out = await migrate(files);
  assert.match(out["vite.config.ts"]!, /\/\/ next\.config's @next\/mdx options weren't converted \(remarkPlugins isn't an array literal\)/);
  assert.doesNotMatch(out["vite.config.ts"]!, /import mdx from/);
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some((f) => f.file === "next.config.ts" && f.line === 4 && /@next\/mdx's options aren't converted/.test(f.why)), JSON.stringify(flagged));
});

test("an import app.config uses only as a type stays", async () => {
  // apps/website: `import { NextConfig } from "next"` read only in `const config: NextConfig`.
  const out = await migrate({
    "next.config.ts": `import { NextConfig } from "next";\nimport type { Redirect } from "./types";\n\nconst extra: Redirect[] = [];\nconst config: NextConfig = { redirects: async () => extra };\nexport default config;\n`,
    "types.ts": `export type Redirect = { source: string; destination: string; permanent: boolean };\n`,
  });
  const app = out["app.config.ts"]!;
  assert.match(app, /import \{ NextConfig \} from "\.\/src\/start\/next\/request";|import type \{ NextConfig \} from "\.\/src\/start\/next\/request";/);
  assert.match(app, /import type \{ Redirect \} from "\.\/types";/);
});

test("a CommonJS next.config becomes an app.config module with a default export", async () => {
  const out = await migrate({ "next.config.ts": null as never, "next.config.js": `const nextConfig = { reactStrictMode: true, swcMinify: true };\nmodule.exports = nextConfig;\n` });
  assert.match(out["app.config.ts"]!, /\nexport default nextConfig;\n$/);
});

test("a tsconfig path with a longer prefix comes before a shorter one in Vite's aliases", async () => {
  const out = await migrate({
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"], "@/public/*": ["./public/*"] } } }),
  });
  const config = out["vite.config.ts"]!;
  assert.ok(config.indexOf("^@\\/public\\/(.*)$") < config.indexOf("^@\\/(.*)$"));
});

test("declaration-only tsconfig aliases are not emitted as runtime Vite aliases", async () => {
  const paths = {
    react: ["./node_modules/@types/react"],
    "declared-lib": ["./types/declared-lib.d.mts"],
    "runtime-lib": ["./src/runtime.ts"],
  };
  const out = await migrate({ "tsconfig.json": JSON.stringify({ compilerOptions: { paths } }) });
  const config = out["vite.config.ts"]!;
  assert.match(config, /tsconfigPaths: true/);
  assert.match(config, /typeOnlyRuntimeAliases\(\)/);
  assert.match(config, /new Set\(\["react","declared-lib"\]\)/);
  assert.match(config, /createIdResolver\(config, \{ tsconfigPaths: false \}\)/);
  assert.match(config, /find: \/\^runtime-lib\$\//);
  assert.doesNotMatch(config, /find: \/\^(?:react|declared-lib)\$\//);
  const retained = JSON.parse(out["tsconfig.json"]!).compilerOptions.paths;
  for (const [name, target] of Object.entries(paths)) assert.deepEqual(retained[name], target);
});

test("the built server loads the .env files when it starts, before the app's modules", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /runtimeEnvBuild\(\)/);
  assert.match(out["src/start/runtime-env-build.ts"]!, /import "\.\/\$\{bootstrapFile\}";/);
  assert.match(out["src/start/runtime-env-bootstrap.mjs"]!, /loadEnvFiles\(process\.cwd\(\), development\)/);
  assert.match(out["src/start/load-env.ts"]!, /import \{ loadEnvFiles \} from "\.\/runtime-env-bootstrap\.mjs"/);
  assert.ok(out["vite.config.ts"]!.indexOf('import "./src/start/load-env"') < out["vite.config.ts"]!.indexOf('from "./app.config"'));
});

test("the built server exits on SIGTERM and SIGINT as next start does (a Nitro plugin)", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /"\.\/src\/start\/runtime-env\.ts", ?"\.\/src\/start\/exit-on-signal\.ts"/);
  assert.match(out["src/start/exit-on-signal.ts"]!, /export default function exitOnSignalPlugin/);
});

test("vite.config keeps a required external that can't load lazy, ahead of Nitro's require-to-import facade", async () => {
  const config = (await migrate({}))["vite.config.ts"]!;
  assert.match(config, /import \{ lazyRequireExternals(, optionalRequiresInDeps)? \} from "\.\/src\/start\/server-externals";/);
  assert.ok(config.indexOf("lazyRequireExternals(),") > 0 && config.indexOf("lazyRequireExternals(),") < config.indexOf("nitro({"));
});

test("server function calls from the browser name the page the router is loading: Start's entry is the page-request middleware", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /tanstackStart\(\{[^)]*start: \{ entry: "start\/next-page-request" \}/);
  assert.match(out["src/router.tsx"]!, /import \{ setPageRouter \} from "\.\/start\/next-page-request";[\s\S]*setPageRouter\(router\);/);
  assert.match(out["src/start/next-page-request.ts"]!, /export const startInstance = createStart/);
  assert.ok(out["src/start/next/page-headers.ts"]);
});

test("next.config's turbopack.resolveAlias entries are Vite aliases", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /alias: \[\n\s*\.\.\.turbopackAliases\(\),/);
});

test("React 19 stays at the app's own version, so a workspace keeps one copy", async () => {
  const out = await migrate({ "package.json": manifest({ dependencies: { next: "16.2.0", react: "19.2.1", "react-dom": "19.2.1" } }) });
  const pkg = JSON.parse(out["package.json"]!);
  assert.deepEqual([pkg.dependencies.react, pkg.dependencies["react-dom"]], ["19.2.1", "19.2.1"]);
});

test("next.config's @svgr/webpack rule makes every .svg import a component through vite-plugin-svgr", async () => {
  const out = await migrate({ "next.config.ts": `export default { turbopack: { rules: { "*.svg": { loaders: ["@svgr/webpack"], as: "*.js" } } } };\n` });
  assert.match(out["vite.config.ts"]!, /svgr\(\{ include: "\*\*\/\*\.svg" \}\)/);
  assert.equal(JSON.parse(out["package.json"]!).devDependencies["vite-plugin-svgr"], "5.2.0");
});

test("next-intl's plugin stays around the exported config, after turbopack-env, so it adds its Turbopack aliases", async () => {
  const out = await migrate({ "next.config.ts": `import createNextIntlPlugin from "next-intl/plugin";\nimport { withSentryConfig } from "@sentry/nextjs";\nconst config = { reactStrictMode: true };\nexport default withSentryConfig(createNextIntlPlugin("./i18n.ts")(config), {});\n` });
  assert.match(out["app.config.ts"]!, /^import "\.\/src\/start\/next\/turbopack-env";\n/);
  assert.match(out["app.config.ts"]!, /export default createNextIntlPlugin\("\.\/i18n\.ts"\)\(config\);/);
});

test("a next-intl wrapper configures Vite without loading build tooling at runtime", async () => {
  const out = await migrate({
    "next.config.mjs": `import intl from "next-intl/plugin";
const withIntl = intl("./i18n/request.ts");
export default withIntl({ basePath: "/docs", reactStrictMode: true });`,
    "i18n/request.ts": `export default () => ({ locale: "en", messages: {} });`,
  });
  assert.match(out["app.config.ts"]!, /export default withIntl\(/);
  assert.match(out["app.runtime.config.ts"]!, /export default \{\s*basePath: "\/docs"/);
  assert.doesNotMatch(out["app.runtime.config.ts"]!, /next-intl\/plugin|withIntl\s*\(/);
  // The server gets that config's options evaluated when the app builds, not the module itself.
  assert.match(out["src/server.ts"]!, /import appConfig from "virtual:next-to-start\/config"/);
  assert.match(out["vite.config.ts"]!, /nextConfigAtBuild\(\(\) => import\("\.\/app\.runtime\.config"\)\)/);
  assert.match(out["vite.config.ts"]!, /\.\.\.turbopackAliases\(\)/);
});

test("a plugin call wrapping an inline config object leaves a valid config", async () => {
  const out = await migrate({ "next.config.ts": `import createNextIntlPlugin from "next-intl/plugin";\nexport default createNextIntlPlugin()({ poweredByHeader: false, reactStrictMode: true });\n` });
  assert.match(out["app.config.ts"]!, /export default createNextIntlPlugin\(\)\(\{\n  reactStrictMode: true,\n\}\);/);
});

test("app.config without a plugin doesn't import turbopack-env", async () => {
  const out = await migrate({ "next.config.ts": `export default { reactStrictMode: true };\n` });
  assert.doesNotMatch(out["app.config.ts"]!, /turbopack-env/);
});

test("escaped config property names survive migration, including bracket reads through a binding", async () => {
  const out = await migrate({
    "next.config.mjs": String.raw`const config = { "ba\x73ePath": "/docs", experimental: { ppr: false }, distDir: "dropped" };
con\u0066ig["\x65xperimental"].ppr = true;
export default config;`,
  });
  assert.match(out["app.config.ts"]!, /(?:basePath|ba\\x73ePath)["']?\s*:\s*["']\/docs["']/);
  assert.match(out["app.config.ts"]!, /experimental:\s*\{\s*ppr:\s*false/);
  assert.doesNotMatch(out["app.config.ts"]!, /distDir/);
});

test("Next's basePath mounts Start routes and Vite assets at the same prefix", async () => {
  const out = await migrate({
    "next.config.mjs": `export default { basePath: process.env.DOCS_BASE || "/docs" };`,
  });
  assert.match(out["app.config.ts"]!, /basePath: process\.env\.DOCS_BASE \|\| "\/docs"/);
  assert.match(out["vite.config.ts"]!, /base: basePath \|\| "\/"/);
});

test("next.config text after a non-ASCII character is edited in place", async () => {
  const out = await migrate({ "next.config.ts": `// routes — redirects\nconst config = { reactStrictMode: true, poweredByHeader: false };\nexport default config;\n` });
  assert.match(out["app.config.ts"]!, /^const config = \{\n {2}reactStrictMode: true,\n\};\nexport default config;$/m);
});

test("a config exported through a conditional of differently wrapped copies exports the config", async () => {
  const out = await migrate({
    "next.config.ts": `import { withSentryConfig } from "@sentry/nextjs/config";\nimport createBundleAnalyzer from "@next/bundle-analyzer";\nconst withBundleAnalyzer = createBundleAnalyzer({ enabled: false });\nconst config = { reactStrictMode: true };\nconst analyzed = withBundleAnalyzer(config);\nexport default process.env.SELF_HOSTED ? analyzed : withSentryConfig(analyzed, {});\n`,
  });
  assert.match(out["app.config.ts"]!, /export default config;/);
  assert.doesNotMatch(out["app.config.ts"]!, /withSentryConfig|withBundleAnalyzer/);
});

test("a removed CommonJS config wrapper doesn't leave a require in an ESM config", async () => {
  const out = await migrate({
    "next.config.js": `const withBundleAnalyzer = require('@next/bundle-analyzer')({ enabled: true })
const config = { reactStrictMode: true }
module.exports = process.env.ANALYZE ? withBundleAnalyzer(config) : config
`,
  });
  assert.match(out["app.config.ts"]!, /export default config/);
  assert.doesNotMatch(out["app.config.ts"]!, /require\(|withBundleAnalyzer/);
});

test("a server action runs through runAction, so a revalidatePath() in it re-runs the page's loaders", async () => {
  const out = await migrate({
    "app/actions.ts": `"use server";\nimport { revalidatePath } from "next/cache";\n\nexport async function save(name: string) {\n  revalidatePath("/");\n  return name;\n}\n`,
  });
  const actions = out["app/actions.ts"]!;
  assert.match(out["app/actions.next-action-implementation.server.ts"]!, /import \{ revalidatePath \} from "\.\.\/src\/start\/next\/cache";/);
  assert.doesNotMatch(actions, /next\/cache|revalidatePath/);
  assert.match(actions, /\.handler\(\(\{ data \}\) => runAction\(\(\) => save\$action\(/);
  assert.match(out["src/router.tsx"]!, /setActionRouter\(router\);/);
});

test("a dynamic Next import inside a server action is rewritten before wrapping the body", async () => {
  const out = await migrate({
    "app/actions.ts": `"use server";\n\nexport async function read() {
  const { cookies } = await import("next/headers");
  return (await cookies()).get("example")?.value;
}\n`,
  });
  const actions = out["app/actions.ts"]!;
  assert.match(out["app/actions.next-action-implementation.server.ts"]!, /await import\("\.\.\/src\/start\/next\/headers"\)/);
  assert.match(actions, /import type \* as implementation from "\.\/actions\.next-action-implementation\.server";/);
  assert.match(actions, /createServerOnlyFn\(\(async \(\.\.\.args: Parameters<typeof implementation\["read"\]>\) => \(await import\("\.\/actions\.next-action-implementation\.server"\)\)\["read"\]\(\.\.\.args\)\) as typeof implementation\["read"\]\)/);
  assert.doesNotMatch(actions, /^import (?!type\b).*\.next-action-implementation\.server"/m);
});

// A rest parameter takes every argument: a .bind() value and a form's FormData both reach it.
test("an action with a rest parameter passes on every argument", async () => {
  const out = await migrate({
    "app/actions.ts": `"use server";\n\nexport async function record(...args: unknown[]) {\n  return args.length;\n}\nexport async function pair(label: string, ...rest: unknown[]) {\n  return label + rest.length;\n}\nexport async function one(formData: FormData) {\n  return formData.get("a");\n}\n`,
  });
  const actions = out["app/actions.ts"]!;
  assert.match(actions, /serverAction<typeof implementation\["record"\]>\(record\$fn, Infinity, record\$action\);/);
  assert.match(actions, /serverAction<typeof implementation\["pair"\]>\(pair\$fn, Infinity, pair\$action\);/);
  assert.match(actions, /serverAction<typeof implementation\["one"\]>\(one\$fn, 1, one\$action\);/);
});

test("an action built by a library call is a server action that passes on every argument", async () => {
  const out = await migrate({
    "app/actions.ts": `"use server";\nimport { client } from "./client";\n\nexport const upgrade = client.action(async ({ input }) => {\n  const session = (id: string) => input + id;\n  return session("a");\n});\n`,
  });
  const actions = out["app/actions.ts"]!;
  assert.match(actions, /serverAction<typeof implementation\["upgrade"\]>\(upgrade\$fn, Infinity, upgrade\$action\);/);
  assert.doesNotMatch(actions, /session\$action/);
});

test("an action facade preserves aliases, defaults and type exports and flags non-actions", async () => {
  const source = `"use strict"; "use server";
type Data = { ok: boolean };
export type { Data as Result };
export interface Input { value: number }
const privateOption = "private";
async function perform(input: Input) { return input; }
export default perform;
export { privateOption as option, perform as execute };
export { perform as serverAction, perform as class, perform as execute$fn };
export { work as forwarded } from "./other";
export class Settings {}
export const alsoPerform = async () => 1, version = 42;
export * from "./other";`;
  const files = { "app/actions.ts": source, "app/other.ts": `export async function work() {}` };
  const out = await migrate(files);
  const facade = out["app/actions.ts"]!;
  assert.match(facade, /export type \{ Result, Input \} from/);
  for (const name of ["execute", "forwarded", "alsoPerform"]) {
    assert.match(facade, new RegExp(`export const ${name} = serverAction`), name);
  }
  for (const name of ["default", "serverAction", "class", "execute\\$fn"]) {
    assert.match(facade, new RegExp(`as ${name} \\};`), name);
  }
  assert.doesNotMatch(facade, /privateOption|class Settings|version|from "\.\/other"/);
  const impl = out["app/actions.next-action-implementation.server.ts"]!;
  assert.match(impl, /import "@tanstack\/react-start\/server-only";/);
  assert.doesNotMatch(impl, /"use server"/);
  assert.match(impl, /const privateOption = "private";/);
  const { flagged } = await outputOf(files);
  for (const name of ["option", "Settings", "version", "*"]) assert.ok(
    flagged.some(flag => flag.file === "app/actions.ts" && flag.line && flag.why.includes(`export ${name}:`)),
    `named diagnostic for ${name}`,
  );
});

test("a catch-all page is the splat route itself, so a sibling group's index page still serves its path", async () => {
  const out = await migrate({
    "app/[locale]/[...notFound]/page.tsx": `export default function NotFound() {\n  return <p>missing</p>;\n}\n`,
    "app/[locale]/(dashboard)/page.tsx": `export default function Home() {\n  return <p>home</p>;\n}\n`,
  });
  assert.match(out["src/routes/$locale/$.tsx"]!, /createFileRoute\("\/\$locale\/\$"\)/);
  assert.equal(out["src/routes/$locale/$/index.tsx"], undefined);
});

test("a page that only calls notFound() is called in the loader, so the not-found reaches TanStack", async () => {
  const out = await migrate({
    "app/[...slug]/page.tsx": `import { notFound } from "next/navigation";\n\nexport default function CatchAll() {\n  notFound();\n}\n`,
  });
  assert.match(out["src/routes/$.tsx"]!, /const page = await settle\(Page\(\)\);/);
});

test("a vitest config's alias object becomes entries ahead of the next/* aliases", async () => {
  const out = await migrate({
    "vitest.config.mts": `import { defineConfig } from "vitest/config";\n\nexport default defineConfig({\n  resolve: {\n    alias: {\n      "@": "./src",\n    },\n  },\n});\n`,
  });
  const config = out["vitest.config.mts"]!;
  assert.match(config, /alias: \[\n {6}\.\.\.Object\.entries\(\{\n {6}"@": "\.\/src",\n {4}\}\)\.map\(\(\[find, replacement\]\) => \(\{ find, replacement \}\)\),\n {6}\{ find: \/\^next/);
  assert.equal(config.match(/\balias\s*:/g)!.length, 1);
});

test("an <html> attribute that reads a value the root layout computes as it renders reaches the document through the root route's beforeLoad", async () => {
  const out = await migrate({
    "app/layout.tsx": `export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const styles = { color: "red" };
  return (
    <html lang="en" style={styles}>
      <body>{children}</body>
    </html>
  );
}
`,
  });
  const root = out["src/routes/__root.tsx"]!;
  assert.match(out["app/layout.tsx"]!, /export async function nextToStartDocumentAttributes\(\{ children \}: \{ children: React\.ReactNode \}\) \{\n {2}const styles = \{ color: "red" \};\n {2}return \{ html: \{ "style": \(styles\) \}, body: \{  \} \};\n\}/);
  assert.match(root, /import RootLayout, \{ nextToStartDocumentAttributes \} from "\.\.\/\.\.\/app\/layout";/);
  assert.match(root, /beforeLoad: async \(\) => \(\{ documentAttributes: await loadDocumentAttributes\(\) \}\),/);
  assert.match(root, /documentAttributesWork\(\(\) => nextToStartDocumentAttributes\(\{ children: null \}\)\)/);
  assert.match(root, /const documentAttributes = useMatches\(\{ select: documentAttributesOf \}\);\n {2}return \(\n {4}<html lang="en" \{\.\.\.documentAttributes\.html\}>/);
  assert.doesNotMatch(root, /Not carried over/);
});

// the fixture: `const locale = await getLocale(); const { langDir, hrefLang } = …;` then `<html dir={langDir} lang={hrefLang}>`.
test("a root layout under [locale] that computes <html lang dir> as it renders: its layout route's beforeLoad computes them for the document", async () => {
  const files = {
    "app/layout.tsx": null as never,
    "app/page.tsx": null as never,
    "locale.ts": `export async function getLocale() {\n  return "en";\n}\nexport const locales = [{ code: "en", hrefLang: "en-GB", langDir: "ltr" }];\n`,
    "app/[locale]/layout.tsx": `import type { FC, PropsWithChildren } from "react";
import { getLocale, locales } from "../../locale";

const RootLayout: FC<PropsWithChildren> = async ({ children }) => {
  const locale = await getLocale();
  const { langDir, hrefLang } = locales.find(l => l.code === locale) || locales[0];
  return (
    <html dir={langDir} lang={hrefLang} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
};

export default RootLayout;
`,
    "app/[locale]/page.tsx": `export default function Home() {\n  return <h1>Home</h1>;\n}\n`,
  };
  const out = await migrate(files);
  assert.match(out["app/[locale]/layout.tsx"]!, /export async function nextToStartDocumentAttributes\(\{ children \}: Parameters<typeof RootLayout>\[0\]\) \{\n {2}const locale = await getLocale\(\);\n {2}const \{ langDir, hrefLang \} = locales\.find\(l => l\.code === locale\) \|\| locales\[0\];\n {2}return \{ html: \{ "dir": \(langDir\), "lang": \(hrefLang\) \}, body: \{  \} \};\n\}/);
  const layoutRoute = out["src/routes/$locale/route.tsx"]!;
  assert.match(layoutRoute, /nextToStartDocumentAttributes\(/);
  // A URL no page serves is the root 404 before the lifted attribute code runs.
  assert.match(layoutRoute, /beforeLoad: async \(\{ params(?:, location)?, matches \}\) => \{\n {4}noPageNotFound\(matches\);\n {4}return \{ documentAttributes: await loadDocumentAttributes\(\{ data: \{ params: params as Record<string, string>(?:, path: location\.pathname)? \} \}\) \};\n {2}\}/);
  const root = out["src/routes/__root.tsx"]!;
  assert.match(root, /<html suppressHydrationWarning \{\.\.\.documentAttributes\.html\}>/);
  const { flagged } = await outputOf(files);
  assert.ok(!flagged.some((flag) => /isn't carried to the document/.test(flag.why)));
});

// The fixture: `<html lang={await getLocale()}>` went into the synchronous RootDocument, and vite build failed to parse it.
test("<html lang={await getLocale()}> on the root layout: the await stays in the layout's attributes function, not in RootDocument", async () => {
  const out = await migrate({
    "locale.ts": `export async function getLocale() {\n  return "fr";\n}\n`,
    "app/layout.tsx": `import { getLocale } from "../locale";
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await getLocale()}>
      <body>{children}</body>
    </html>
  );
}
`,
  });
  const root = out["src/routes/__root.tsx"]!;
  assert.doesNotMatch(root, /\bawait getLocale\b/);
  assert.match(root, /<html \{\.\.\.documentAttributes\.html\}>/);
  assert.match(out["app/layout.tsx"]!, /export async function nextToStartDocumentAttributes\(\{ children \}: \{ children: React\.ReactNode \}\) \{\n\n? {2}return \{ html: \{ "lang": \(await getLocale\(\)\) \}, body: \{  \} \};\n\}/);
});

// Copying every expression statement ran setRequestLocale(), await track() or console.log twice per request.
test("the document attributes function copies only the declarations the attributes read; an effect before them makes it flagged instead", async () => {
  const layout = (body: string) => `import { getLocale, setRequestLocale, track } from "../locale";
export default async function RootLayout({ children }: { children: React.ReactNode }) {
${body}
  return (
    <html lang={locale}>
      <body>{children}</body>
    </html>
  );
}
`;
  const locale = { "locale.ts": `export async function getLocale() {\n  return "fr";\n}\nexport function setRequestLocale(_: string) {}\nexport async function track() {}\n` };
  const after = await migrate({ ...locale, "app/layout.tsx": layout(`  const locale = await getLocale();\n  const unused = 1;\n  await track();\n  console.log("render", unused);`) });
  const lifted = /export async function nextToStartDocumentAttributes[^]*\n\}/.exec(after["app/layout.tsx"]!)?.[0] ?? "";
  assert.match(lifted, /const locale = await getLocale\(\);/);
  assert.doesNotMatch(lifted, /track|console|unused/);
  const files = { ...locale, "app/layout.tsx": layout(`  setRequestLocale("fr");\n  const locale = await getLocale();`) };
  const between = await migrate(files);
  assert.doesNotMatch(between["app/layout.tsx"]!, /nextToStartDocumentAttributes/);
  const { flagged } = await outputOf(files);
  assert.match(flagged.find((f) => /isn't carried to the document/.test(f.why))?.why ?? "", /it runs setRequestLocale\("fr"\); before the statements that compute it/);
});

test("an <html> attribute computed in nested code stays out of the document, and is flagged", async () => {
  const files = {
    "app/layout.tsx": `export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let theme = "light";
  if (Date.now() > 0) {
    const dark = true;
    theme = dark ? "dark" : "light";
  }
  return (
    <html lang="en" className={theme}>
      <body>{children}</body>
    </html>
  );
}
`,
  };
  const out = await migrate(files);
  const root = out["src/routes/__root.tsx"]!;
  assert.match(root, /<html lang="en">/);
  assert.match(root, /\/\/ Not carried over: <html className=\{theme\}>/);
  assert.doesNotMatch(out["app/layout.tsx"]!, /nextToStartDocumentAttributes/);
  const { flagged } = await outputOf(files);
  assert.match(flagged.find((flag) => flag.file === "app/layout.tsx" && /isn't carried to the document/.test(flag.why))?.why ?? "",
    /<html className=\{theme\}> isn't carried to the document in src\/routes\/__root\.tsx: the layout computes it as it renders, and the layout runs other code \(if statement\) before it renders <html>\. Set it in RootDocument there/);
});

test("an app whose PostCSS config runs Tailwind gets Tailwind's Vite plugin at the same version", async () => {
  const out = await migrate({
    "package.json": manifest({ devDependencies: { "@tailwindcss/postcss": "^4.1.18" } }),
    "postcss.config.mjs": `export default { plugins: { "@tailwindcss/postcss": {} } };\n`,
  });
  assert.match(out["vite.config.ts"]!, /\btailwindcss\(\),\s*packageAliases\(\),/);
  assert.equal(JSON.parse(out["package.json"]!).devDependencies["@tailwindcss/vite"], "^4.1.18");
});

const OG_IMAGE = `import { ImageResponse } from "next/og";\n\nexport default async function Image({ params }: { params: Promise<{ slug: string }> }) {\n  const { slug } = await params;\n  return new ImageResponse(<div>{slug}</div>);\n}\n`;

test("an opengraph-image file is a server route at the URL Next.js served it from", async () => {
  const out = await migrate({
    "app/blog/[slug]/page.tsx": `export default function Post() {\n  return <p>post</p>;\n}\n`,
    "app/blog/[slug]/opengraph-image.tsx": OG_IMAGE,
  });
  const route = out["src/routes/blog/$slug/opengraph-image.ts"]!;
  assert.match(route, /createFileRoute\("\/blog\/\$slug\/opengraph-image"\)/);
  assert.match(route, /render\(\{ params: syncable\(params\) \}\)/);
});

test("the page in an opengraph-image's folder names the image in its head", async () => {
  const out = await migrate({
    "app/blog/[slug]/page.tsx": `export default function Post() {\n  return <p>post</p>;\n}\n`,
    "app/blog/[slug]/opengraph-image.tsx": OG_IMAGE,
  });
  assert.match(out["src/routes/blog/$slug/index.tsx"]!, /metadataToHead\(undefined, undefined, \{ openGraph: `\/blog\/\$\{data\.params\.slug\}\/opengraph-image` \}\)/);
});

test("an image file under a catch-all is skipped, since Next.js served one per path", async () => {
  const out = await migrate({
    "app/docs/[...path]/page.tsx": `export default function Doc() {\n  return <p>doc</p>;\n}\n`,
    "app/docs/[...path]/opengraph-image.tsx": OG_IMAGE,
  });
  assert.equal(Object.keys(out).some((f) => f.endsWith("opengraph-image.ts")), false);
});

test("a font fetched from a URL beside the module is inlined as a Response, since Node's fetch can't load file: URLs", async () => {
  const out = await migrate({
    "app/opengraph-image.tsx": `import { ImageResponse } from "next/og";\n\nexport default async function Image() {\n  const font = await fetch(new URL("./fonts/Inter.otf", import.meta.url)).then((res) => res.arrayBuffer());\n  return new ImageResponse(<div>hi</div>, { fonts: [{ name: "Inter", data: font }] });\n}\n`,
    "app/fonts/Inter.otf": "font bytes",
  });
  const config = out["vite.config.ts"]!;
  assert.match(config, /"file": "\.\/app\/fonts\/Inter\.otf",\n\s*"sync": false,\n\s*"response": true/);
});

test("TypeScript 4 goes to TypeScript 5, which reads tsconfig's bundler module resolution", async () => {
  const out = await migrate({
    "package.json": manifest({ devDependencies: { typescript: "4.7.4" } }),
  });
  assert.equal(JSON.parse(out["package.json"]!).devDependencies.typescript, "^5.9.3");
});

test("a Next typegen script generates the Start route tree once before tsc", async () => {
  const out = await migrate({
    "package.json": manifest({
      scripts: {
        "type-check": "next typegen && tsc --noEmit",
        "build": "next typegen && next build",
        "build-and-check": "next typegen && next build && tsc --noEmit",
        typegen: "next typegen",
      },
      devDependencies: { typescript: "^5.9.0" },
    }),
  });
  const scripts = JSON.parse(out["package.json"]!).scripts;
  assert.equal(scripts["type-check"], "tsr generate && tsc --noEmit");
  assert.equal(scripts.typegen, "tsr generate");
  assert.equal(scripts.build, "tsr generate && vite build");
  assert.equal(scripts["build-and-check"], "tsr generate && vite build && tsc --noEmit");
});

test("standalone start scripts follow Nitro and other Next-only packaging commands are flagged", async () => {
  const files = {
    "package.json": manifest({ scripts: {
      start: "node ./.next/standalone/server.js",
      package: "npm run build && cp -r .next/static .next/standalone/.next/",
      patch: "next-ws patch --yes",
    } }),
  };
  const out = await migrate(files);
  const scripts = JSON.parse(out["package.json"]!).scripts;
  assert.equal(scripts.start, "node .output/server/index.mjs");
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some((flag) => /script package/.test(flag.why)));
  assert.ok(flagged.some((flag) => /script patch/.test(flag.why)));
});

test("next-ws UPGRADE exports are flagged without losing ordinary HTTP handlers", async () => {
  const files = {
    "app/api/socket/route.ts": `export function GET() { return new Response("Upgrade Required", { status: 426 }); }\nexport function UPGRADE() {}`,
    "app/api/socket-only/route.ts": `export { upgrade as UPGRADE } from "./ws";`,
    "app/api/socket-only/ws.ts": `export function upgrade() {}`,
  };
  const out = await migrate(files);
  assert.match(out["src/routes/api/socket/route.ts"]!, /\bGET\b/);
  assert.doesNotMatch(out["src/routes/api/socket/route.ts"]!, /\bUPGRADE\b/);
  assert.equal(out["src/routes/api/socket-only/route.ts"], undefined);
  const { flagged } = await outputOf(files);
  assert.equal(flagged.filter((f) => /UPGRADE/.test(f.why)).length, 2);
});

test("handlers exported through destructured bindings are wired by their exported names", async () => {
  const out = await migrate({
    "app/api/tasks/[id]/route.ts": `import { handlers } from "./handlers";
export const { GET, submit: POST, OPTIONS: helper } = handlers;`,
    "app/api/tasks/[id]/handlers.ts": `export const handlers = {
  GET: (request: Request) => new Response(request.method),
  submit: (request: Request) => new Response(request.method),
  OPTIONS: () => new Response(null, { status: 204 }),
};`,
  });
  const route = out["src/routes/api/tasks/$id/route.ts"]!;
  assert.match(route, /import\.meta\.viteRsc\.loadModule\("rsc", "next-requests"\)/);
  assert.match(out["src/start/rsc-requests.ts"]!, /"app\/api\/tasks\/\[id\]\/route\.ts": \(\) => import\("\.\.\/\.\.\/app\/api\/tasks\/\[id\]\/route"\)/);
  assert.match(route, /const \{ GET \} = await loadHandler\(\)/);
  assert.match(route, /const \{ POST \} = await loadHandler\(\)/);
  assert.match(route, /\bGET\b.*=>.*toNextRequest\(request\)/);
  assert.match(route, /\bPOST\b.*=>.*toNextRequest\(request\)/);
  assert.doesNotMatch(route, /OPTIONS:.*\bOPTIONS\(|\bhelper\b/);
});

test("Next-specific test configuration and private application imports are flagged", async () => {
  const { flagged } = await outputOf({
    "jest.config.ts": `import nextJest from "next/jest.js";\nexport default nextJest({ dir: process.cwd() })({});`,
    "app/private.ts": `import { RequestCookiesAdapter } from "next/dist/server/web/spec-extension/adapters/request-cookies";\nexport const adapter = RequestCookiesAdapter;`,
  });
  assert.ok(flagged.some((f) => f.file === "jest.config.ts" && /next\/jest.*plain Jest/.test(f.why)));
  assert.ok(flagged.some((f) => f.file === "app/private.ts" && /next\/dist\//.test(f.why)));
});

test("a private Next cookie store type is migrated without pulling in its runtime adapter", async () => {
  const out = await migrate({
    "app/reader.ts": `import { ReadonlyRequestCookies as Store } from "next/dist/server/web/spec-extension/adapters/request-cookies";\nexport type Reader = (store: Store) => string;`,
  });
  assert.match(out["app/reader.ts"]!, /import type \{ ReadonlyRequestCookies as Store \} from "\.\.\/src\/start\/next\/headers"/);
  const headers = out["src/start/next/headers.ts"]!;
  assert.match(headers, /headers = createServerOnlyFn\(\(\): Promise<ReadonlyHeaders>/);
  assert.match(headers, /cookies = createServerOnlyFn\(\(\): Promise<ReadonlyRequestCookies> => syncable/);
});

test("a type-only Next image response import uses the public OG package, not the request stand-in", async () => {
  const out = await migrate({
    "app/options.ts": `import type { ImageResponseOptions as OgOptions } from "next/server";
export const options: OgOptions = { width: 1200 };
`,
    "app/route.ts": `import { NextResponse } from "next/server"; export function GET() { return NextResponse.json({ ok: true }); }`,
  });
  assert.match(out["app/options.ts"]!, /import type \{ ImageResponseOptions as OgOptions \} from "@vercel\/og"/);
  assert.match(out["app/route.ts"]!, /from ["']\.\.\/src\/start\/next\/server["']/);
  assert.equal(JSON.parse(out["package.json"]!).dependencies["@vercel/og"], "1.0.1");
});

test("Vite and Nitro both keep packages that need their on-disk resource files", async () => {
  const out = await migrate({
    "next.config.ts": `export default { serverExternalPackages: ["worker-pkg"] };`,
  });
  const vite = out["vite.config.ts"]!;
  assert.match(vite, /nextServerExternals = .*"jsdom"/);
  assert.match(vite, /external: \[\.\.\.nextServerExternals, \.\.\.localPackageImportAssets\.map\(p => p\.name\), \.\.\.\(\(appConfig as \{ serverExternalPackages\?: string\[\] \}\)\.serverExternalPackages/);
  assert.match(vite, /\.filter\(\(p\) => !transpilePackages\.includes\(p\) && resolvableFromApp\(p\)\)/);
  const traceList = /const serverFileAssets = new Set\((\[[^\n]+\])\);/.exec(vite)?.[1];
  assert.ok(traceList);
  const packages: string[] = JSON.parse(traceList);
  for (const name of ["jsdom", "pino", "pino-pretty", "thread-stream", "playwright-core", "@sparticuz/chromium"])
    assert.ok(packages.includes(name));
  assert.ok(!packages.includes("worker-pkg"));
  assert.match(vite, /workerPackageTraces(?::[^=]*?)? = serverResolve\.external\.filter\(\(p\) => serverFileAssets\.has\(p\)\)/);
  assert.match(vite, /nitro\(\{ wasm: false, traceDeps: workerPackageTraces,/);
});

test("after() imports report that the stand-in cannot promise response lifetime", async () => {
  const { flagged } = await outputOf({
    "app/api/report/route.ts": `import { after as finish } from "next/server";
export function GET() {
  finish(() => undefined);
  return new Response("ok");
}`,
  });
  assert.ok(flagged.some((f) => f.file === "app/api/report/route.ts" && /after\(\).*request lifetime.*durable job/.test(f.why)));
});

test("app-owned .client filenames get exact server import-protection exemptions", async () => {
  const out = await migrate({
    "app/groups/[id]/panel.client.tsx": `"use client";\nexport default function Panel() { return <button />; }`,
    "app/groups/[id]/browser-only.client.ts": `export const browser = window;`,
    "app/groups/[id]/shared.client.generated.ts": `export const value = 1;`,
  });
  const vite = out["vite.config.ts"]!;
  const exclusions = [...vite.matchAll(/new RegExp\(("(?:\\.|[^"\\])*")\)/g)].map((match) => new RegExp(JSON.parse(match[1]!)));
  assert.ok(exclusions.some((path) => path.test("app/groups/[id]/panel.client.tsx")));
  assert.ok(exclusions.some((path) => path.test("app/groups/[id]/browser-only.client.ts")));
  assert.ok(exclusions.some((path) => path.test("app/groups/[id]/shared.client.generated.ts")));
  assert.ok(!exclusions.some((path) => path.test("app/groups/x/panel.client.tsx")));
});

test("a src/ server route can keep a transitive import of a shared module named .client", async () => {
  const out = await migrate({
    "src/app/page.tsx": `import { format } from "../lib/format";\nexport default function Page() { return <p>{format(2)}</p>; }`,
    "src/lib/format.ts": `export { format } from "./fmt.client";`,
    "src/lib/fmt.client.ts": `export const format = (value: number) => value.toFixed(2);`,
  }, "src/app");
  assert.match(out["vite.config.ts"]!, /importProtection:.*src\/lib\/fmt/);
});

test("an error boundary gets both versions of retry without requiring destructured props", async () => {
  const out = await migrate({
    "app/error.tsx": `"use client";
export default function Error(props: { retry: () => void; unstable_retry: () => void }) {
  return <><button onClick={props.retry}>Retry</button><button onClick={props.unstable_retry}>Legacy retry</button></>;
}`,
  });
  assert.match(out["src/routes/index.tsx"]!, /const router = useRouter\(\)/);
  assert.match(out["src/routes/index.tsx"]!, /const retry = \(\) => \{ void router\.invalidate\(\)\.finally\(reset\); \}/);
  assert.match(out["src/routes/index.tsx"]!, /reset, retry, unstable_retry: retry/);
});

test("instrumentation marked use server initializes as a plugin, not an action", async () => {
  const out = await migrate({
    "instrumentation.ts": `"use server";
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./setup");
  }
}`,
    "setup.ts": "export {}",
  });
  const plugin = out["src/start/instrumentation-entry.ts"]!;
  assert.match(plugin, /definePlugin/);
  assert.match(plugin, /await hooks\.register\?\.\(\)/);
  assert.match(plugin, /process\.env\.NEXT_RUNTIME = "nodejs"/);
  assert.match(out["instrumentation.ts"]!, /await import\("\.\/setup"\)/);
  assert.doesNotMatch(out["instrumentation.ts"]!, /use server|createServerFn/);
});

test("shared lint configs retain a Next lint plugin they still import", async () => {
  const files = {
    "package.json": manifest({ devDependencies: { "@next/eslint-plugin-next": "^16.0.0", "eslint-config-next": "^16.0.0" } }),
    "eslint.config.mjs": `import nextPlugin from "@next/eslint-plugin-next";\nexport default [{ plugins: { "@next/next": nextPlugin }, rules: { ...nextPlugin.configs.recommended.rules, "no-eval": "error" } }];`,
  };
  const out = await migrate(files);
  const tools = JSON.parse(out["package.json"]!).devDependencies;
  assert.equal(tools["@next/eslint-plugin-next"], "^16.0.0");
  assert.equal(tools["eslint-config-next"], undefined);
  assert.equal(out["eslint.config.mjs"], undefined);
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some((f) => f.file === "eslint.config.mjs" && /kept @next\/eslint-plugin-next/.test(f.why)));
});

test("app route handlers return 405 for unsupported verbs and supply implicit HEAD and OPTIONS", async () => {
  const out = await migrate({
    "app/api/task/route.ts": "export function POST() { return new Response('created'); }",
    "app/api/hello/route.ts": "export function GET() { return new Response('hello'); }",
  });
  const post = out["src/routes/api/task/route.ts"]!;
  assert.match(post, /GET: \(\) => new Response\(null, \{ status: 405 \}\)/);
  assert.match(post, /Allow: "OPTIONS, POST"/);
  assert.match(post, /\bHEAD: \(\) => new Response\(null, \{ status: 405 \}\)/);
  assert.match(out["src/routes/api/hello/route.ts"]!, /Allow: "GET, HEAD, OPTIONS"/);
});

test("unquoted Next lint extends are retained, but a comment ending in next is not a dependency", async () => {
  const files = { "package.json": manifest({ devDependencies: { "eslint-config-next": "^16" } }) };
  const comment = await migrate({ ...files, "eslint.config.mjs": `// run the formatter next\nexport default [];\n` });
  assert.equal(JSON.parse(comment["package.json"]!).devDependencies["eslint-config-next"], undefined);
  const yaml = await migrate({ ...files, ".eslintrc.yml": "extends:\n  - next/core-web-vitals # framework rules\n" });
  assert.equal(JSON.parse(yaml["package.json"]!).devDependencies["eslint-config-next"], "^16");
});

test("a synchronous server page's guard runs before serializing its render tree", async () => {
  const out = await migrate({
    "app/login/page.tsx": `import { redirect } from "next/navigation";
export default function Login() {
  if (needsSetup()) redirect("/setup");
  return <h1>Login</h1>;
}
declare function needsSetup(): boolean;`,
  });
  assert.match(out["src/routes/login/index.tsx"]!, /const page = await settle\(Page\(\)\)/);
});

test("a next.config plugin the migration drops is reported, with what replaces it", async () => {
  const { dropped } = await outputOf({
    "next.config.mjs": `import { withContentlayer } from "next-contentlayer";\n\nconst nextConfig = { reactStrictMode: true };\n\nexport default withContentlayer(nextConfig);\n`,
  });
  assert.match(dropped.find((d) => d.key === "withContentlayer")!.why, /contentlayer build/);
});

// the fixture: typedRoutes came back under `unknown`, with nothing saying what to do about it.
test("typedRoutes is dropped with what types links now, not reported as unknown", async () => {
  const out = (await outputOf({ "next.config.ts": `const nextConfig = { typedRoutes: true };\nexport default nextConfig;\n` })) as unknown as { dropped: { key: string; why: string }[]; unknown: string[] };
  assert.match(out.dropped.find((d) => d.key === "typedRoutes")?.why ?? "", /TanStack Router types links/);
  assert.ok(!out.unknown.includes("typedRoutes"), out.unknown.join(", "));
});

test("a page written for Next.js 14 gets params it can read without await", async () => {
  const out = await migrate({
    "app/blog/[slug]/page.tsx": `export default function Post({ params }: { params: { slug: string } }) {\n  return <p>{params.slug}</p>;\n}\n`,
  });
  const route = out["src/routes/blog/$slug/index.tsx"]!;
  assert.match(route, /import \{ syncable \} from "\.\.\/\.\.\/\.\.\/start\/next\/syncable";/);
  assert.match(route, /params: syncable\(nextParams\(data\.params, data\.path, \[\["slug","param",1\]\], "page"\)\)/);
});

test("a page that takes no props doesn't import the params helper", async () => {
  const out = await migrate({ "app/blog/[slug]/page.tsx": `export default function Post() {\n  return <p>Post</p>;\n}\n` });
  assert.doesNotMatch(out["src/routes/blog/$slug/index.tsx"]!, /syncable/);
});

test("server.ts imports the modules whose server actions became server functions", async () => {
  const out = await migrate({
    "app/actions.ts": `"use server";\n\nexport async function signOut() {}\n`,
    "app/settings/page.tsx": `"use server";\n\nexport default async function Page() {\n  return <p>Settings</p>;\n}\n`,
  });
  assert.match(out["src/server.ts"]!, /\nimport "\.\.\/app\/actions";\n/);
  assert.doesNotMatch(out["src/server.ts"]!, /settings/);
});

// next start (16.2.0) calls register() once; when it rejects, the server keeps running and answers every
// request with a 500, logging "An error occurred while loading instrumentation hook: <message>"
// (next/dist/server/lib/router-utils/instrumentation-globals.external.js, registerInstrumentation).
// The Nitro plugin's behavior, run, is in tests/generated.test.ts.
test("instrumentation.ts's register() runs in a Nitro plugin", async () => {
  const out = await migrate({ "instrumentation.ts": `export async function register() {\n  await connect();\n}\n` });
  assert.match(out["src/start/instrumentation-entry.ts"]!, /^import \{ definePlugin \} from "nitro";/);
  assert.match(out["src/start/instrumentation-entry.ts"]!, /export default definePlugin\(async \(nitroApp\) => \{/);
});

test("an onRequestError hook keeps the plugin's nitroApp, which it hooks into", async () => {
  const out = await migrate({ "instrumentation.ts": `export async function register() {}\nexport async function onRequestError(error: unknown) {\n  console.error(error);\n}\n` });
  assert.match(out["src/start/instrumentation-entry.ts"]!, /definePlugin\(async \(nitroApp\) => \{/);
  assert.match(out["src/start/instrumentation-entry.ts"]!, /nitroApp\.hooks\.hook\("error"/);
});

test("instrumentation flags installed packages with a react-server export condition", async () => {
  const conditional = JSON.stringify({ exports: { ".": { "react-server": "./rsc.js", default: "./node.js" } } });
  const { flagged } = await outputOf({
    "instrumentation.ts": `import type { Marker } from "type-only";\nimport "normal";\nexport async function register() { await import("@fixture/conditional"); }\n`,
    "node_modules/@fixture/conditional/package.json": conditional,
    "node_modules/type-only/package.json": conditional,
    "node_modules/normal/package.json": JSON.stringify({ exports: { ".": { default: "./node.js" } } }),
  });
  const flags = flagged.filter((flag) => flag.file === "instrumentation.ts");
  assert.equal(flags.length, 1, JSON.stringify(flagged));
  assert.equal(flags[0]!.line, 3);
  assert.match(flags[0]!.why, /@fixture\/conditional.*Node\/default exports instead of react-server/);
});

// The server functions' CSRF check reads allowedOrigins from app.config when the app builds (tests/built-apps.test.ts
// runs it); next.config's serverActions (top-level, or under experimental) has to survive into app.config.
test("the server functions' allow-list is its own module, written once and empty; next.config's allowedOrigins never reaches it and is flagged", async () => {
  const EMPTY = /export const allowedOrigins: readonly string\[\] = checkedOrigins\(\[\n  \/\/ "app\.example\.com",\n\]\);/;
  const plain = `const nextConfig = { experimental: { serverActions: { allowedOrigins: ["my-proxy.com", "*.example.com"] } }, reactStrictMode: true };\nexport default nextConfig;\n`;
  const out = await migrate({ "next.config.ts": plain });
  assert.match(out["src/start/allowed-origins.ts"]!, EMPTY);
  assert.doesNotMatch(out["src/start/allowed-origins.ts"]!, /my-proxy/);
  const { flagged } = await outputOf({ "next.config.ts": plain });
  const flag = flagged.find((f) => f.file === "next.config.ts" && /this app set serverActions\.allowedOrigins in next\.config/.test(f.why));
  assert.ok(flag, "flagged");
  assert.match(flag!.why, /refused until you add those origins to src\/start\/allowed-origins\.ts/);
  assert.match(flag!.why, /next\.config lists \["my-proxy\.com", "\*\.example\.com"\]/, "a plain list is suggested");
  // Whatever next.config does with the name, the list stays empty: it lives in its own module.
  for (const [label, files] of [
    ["top level", { "next.config.ts": `export default { allowedOrigins: ["a.example"], serverActions: { allowedOrigins: ["b.example"] } };\n` }],
    ["spread", { "next.config.ts": `const shared = { experimental: { serverActions: { allowedOrigins: ["c.example"] } } };\nexport default { ...shared, reactStrictMode: true };\n` }],
    ["Object.assign", { "next.config.ts": `const config = { reactStrictMode: true };\nObject.assign(config, { allowedOrigins: ["d.example"], nextToStart: { allowedOrigins: ["d.example"] } });\nexport default config;\n` }],
    ["alias", { "next.config.ts": `const config = { reactStrictMode: true };\nconst c = config;\nc.nextToStart = { allowedOrigins: ["e.example"] };\n(c as any).allowedOrigins = ["e.example"];\nexport default config;\n` }],
    ["inside a kept key", { "next.config.ts": `export default { env: { allowedOrigins: ["f.example"], SITE: "x" } };\n` }],
    ["computed", { "next.config.ts": `const hosts = ["g.example"];\nexport default { experimental: { serverActions: { allowedOrigins: hosts.concat([]) } } };\n` }],
    ["imported", { "next.config.ts": `import { experimental } from "./config/experimental";\nexport default { experimental };\n`, "config/experimental.ts": `export const experimental = { serverActions: { allowedOrigins: ["h.example"] } };\n` }],
  ] as const) {
    const migrated = await migrate(files);
    assert.match(migrated["src/start/allowed-origins.ts"]!, EMPTY, label);
    const result = await outputOf(files);
    assert.ok(result.flagged.some((f) => f.file === "next.config.ts" && /serverActions\.allowedOrigins/.test(f.why)), label);
  }
  // The scan never stops the run: a directory's index is read; a missing file and one it can't parse are named;
  // an import cycle is followed once, and a mention in its second file still flags.
  const dirImport = await outputOf({ "next.config.ts": `import shared from "./config";\nexport default { reactStrictMode: shared.strict };\n`, "config/index.ts": `export default { strict: true };\n` });
  assert.ok(!dirImport.flagged.some((f) => /allowedOrigins/.test(f.why)), "a directory's index is read");
  const missing = await outputOf({ "next.config.ts": `import shared from "./nowhere";\nexport default { reactStrictMode: shared.strict };\n` });
  assert.ok(missing.flagged.some((f) => f.file === "next.config.ts" && /couldn't check "\.\/nowhere" for allowedOrigins/.test(f.why)));
  const broken = await outputOf({ "next.config.ts": `import shared from "./broken";\nexport default { reactStrictMode: shared.strict };\n`, "broken.ts": `export default { strict: true ;\n` });
  assert.ok(broken.flagged.some((f) => f.file === "next.config.ts" && /couldn't check "\.\/broken" for allowedOrigins/.test(f.why)), "a file it can't parse is named");
  const cycle = await outputOf({ "next.config.ts": `import { a } from "./a";\nexport default { reactStrictMode: a };\n`, "a.ts": `import { b } from "./b";\nexport const a = b;\n`, "b.ts": `import { a } from "./a";\nexport const b = true;\nexport const later = () => ({ serverActions: { allowedOrigins: ["i.example"] }, a });\n` });
  assert.ok(cycle.flagged.some((f) => f.file === "next.config.ts" && /this app set serverActions\.allowedOrigins/.test(f.why)), "followed through a cycle");
  // Literal require() and import() of local files are followed too, and a missing require target is named.
  const viaRequire = await outputOf({ "next.config.js": `const a = require("./from-require");\nmodule.exports = { reactStrictMode: a.strict };\n`, "from-require.js": `module.exports = { strict: true, serverActions: { allowedOrigins: ["r.example"] } };\n` });
  assert.ok(viaRequire.flagged.some((f) => /this app set serverActions\.allowedOrigins/.test(f.why)), "through require()");
  const viaImport = await outputOf({ "next.config.mjs": `const extra = (await import("./from-import.mjs")).default;\nexport default { ...extra, reactStrictMode: true };\n`, "from-import.mjs": `export default { serverActions: { allowedOrigins: ["i.example"] } };\n` });
  assert.ok(viaImport.flagged.some((f) => /this app set serverActions\.allowedOrigins/.test(f.why)), "through import()");
  const missingRequire = await outputOf({ "next.config.js": `const a = require("./gone");\nmodule.exports = { reactStrictMode: a.strict };\n` });
  assert.ok(missingRequire.flagged.some((f) => /couldn't check "\.\/gone" for allowedOrigins/.test(f.why)));
  const badJson = await outputOf({ "next.config.js": `const site = require("./site.json");\nmodule.exports = { basePath: site.base };\n`, "site.json": `{ "base": \n` });
  assert.ok(badJson.flagged.some((f) => /couldn't check "\.\/site\.json" for allowedOrigins/.test(f.why)), "malformed JSON is named");
  // No mention, no flag.
  const { flagged: quiet } = await outputOf({ "next.config.ts": `export default { reactStrictMode: true };\n` });
  assert.ok(!quiet.some((f) => /allowedOrigins/.test(f.why)));
  // The entry reads the list from that module and nowhere else; vite.config has no allow-list of its own.
  const entry = (await migrate({}))["src/start/next-page-request.ts"]!;
  assert.match(entry, /^import \{ allowedOrigins \} from "\.\/allowed-origins";$/m);
  assert.doesNotMatch(entry, /ALLOWED_ORIGINS|appConfig/);
  assert.doesNotMatch(out["vite.config.ts"]!, /ALLOWED_ORIGINS|allowedOrigins/);
  assert.match(entry, /requestMiddleware: \[serverFunctionCsrf\]/);
  assert.match(entry.replace(/\n\/\/ /g, " "), /Removing it opens every server function to cross-site form posts/);
});

test("code after next.config's object that uses a key the migration drops keeps that key in app.config, so it still runs", async () => {
  const { stripTypeScriptTypes } = await import("node:module");
  const evaluate = (text: string) => new Function(stripTypeScriptTypes(text).replace(/^import[^\n]*\n/gm, "").replace(/export default /, "return "))();
  const mutated = `const nextConfig = { experimental: { serverActions: { bodySizeLimit: "1mb" }, ppr: true }, reactStrictMode: true };\nnextConfig.experimental.serverActions.bodySizeLimit = "2mb";\nnextConfig.experimental.ppr = false;\nnextConfig["eslint"] = { ignoreDuringBuilds: true };\nexport default nextConfig;\n`;
  const out = (await migrate({ "next.config.ts": mutated }))["app.config.ts"]!;
  assert.match(out, /experimental: \{ serverActions: \{ bodySizeLimit: "1mb" \}, ppr: true \}/, "kept whole, as written");
  const value = evaluate(out) as { experimental: { ppr: boolean; serverActions: { bodySizeLimit: string } } };
  assert.equal(value.experimental.ppr, false, "it runs");
  assert.equal(value.experimental.serverActions.bodySizeLimit, "2mb");
  // A use other than through a property keeps every key.
  const passed = `const nextConfig = { experimental: { ppr: true }, reactStrictMode: true };\nconsole.log(Object.keys(nextConfig));\nexport default nextConfig;\n`;
  assert.match((await migrate({ "next.config.ts": passed }))["app.config.ts"]!, /experimental: \{ ppr: true \}/);
  // Inside an exported function, an arrow and module.exports = () => ...: what the model reads is carried and
  // still runs; what it can't is flagged with the keys it saw, never a broken app.config.
  for (const [label, file, text] of [
    ["function", "next.config.ts", `export default function config() {\n  const c = { reactStrictMode: true, poweredByHeader: false, experimental: { serverActions: { bodySizeLimit: "1mb" } } };\n  c.experimental.serverActions.bodySizeLimit = "2mb";\n  return c;\n}\n`],
    ["arrow", "next.config.ts", `export default () => {\n  const c = { reactStrictMode: true, experimental: { ppr: true } };\n  c.experimental.ppr = false;\n  return c;\n};\n`],
    ["module.exports", "next.config.js", `module.exports = () => {\n  const c = { reactStrictMode: true, experimental: { ppr: true } };\n  c.experimental.ppr = false;\n  return c;\n};\n`],
  ] as const) {
    const appConfig = (await migrate({ [file]: text }))["app.config.ts"]!;
    const result = await outputOf({ [file]: text });
    const flag = result.flagged.find((f) => f.file === file && /couldn't read this config's options/.test(f.why));
    if (flag) assert.match(flag.why, /reactStrictMode/, `${label}: the keys it saw are named`);
    else assert.match(appConfig, /reactStrictMode: true/, `${label}: carried`);
    if (/\bc\.experimental\b/.test(appConfig)) assert.match(appConfig, /experimental:/, `${label}: no write through a dropped key`);
  }
});

test("app.config's require shim is decided per reference, as JavaScript resolves the name, under a name nothing collides with", async () => {
  const SHIM = /import \{ createRequire as (__nextToStartCreateRequire\d*) \} from "node:module";\nconst require = \1\(import\.meta\.url\);/;
  const config = async (text: string) => (await migrate({ "next.config.js": text, "data.json": `{ "a": 1 }\n` }))["app.config.ts"]!;
  // A free require somewhere gets the shim, whatever inner scopes bind.
  for (const [label, text] of [
    ["an inner parameter", `const data = require("./data.json");\nfunction helper(require) { return require("nested"); }\nmodule.exports = { env: { A: String(data.a), B: String(helper(() => "b")) } };\n`],
    ["a catch clause", `let data;\ntry { data = require("./data.json"); } catch (require) { data = require; }\nmodule.exports = { env: { A: String(data.a) } };\n`],
    ["a block's const", `{\n  const require = () => ({ a: 2 });\n  require("x");\n}\nconst data = require("./data.json");\nmodule.exports = { env: { A: String(data.a) } };\n`],
    // A default value reads the name; it doesn't bind it.
    ["a default parameter value", `function load(name, r = require) { return r(name); }\nmodule.exports = { env: { A: String(load("./data.json").a) } };\n`],
    ["free inside a default parameter, beside the body's var", `function load(data = require("./data.json")) { var require = null; return data; }\nmodule.exports = { env: { A: String(load().a) } };\n`],
    ["an arrow's default parameter", `const load = (r = require) => r("./data.json");\nmodule.exports = { env: { A: String(load().a) } };\n`],
    ["a destructuring default", `const { a = require("./data.json").a } = {};\nmodule.exports = { env: { A: String(a) } };\n`],
    ["a destructured key named require", `const { require: r } = { require: (n) => ({ a: n }) };\nconst data = require("./data.json");\nmodule.exports = { env: { A: String(data.a + r("x").a) } };\n`],
  ] as const)
    assert.match(await config(text), SHIM, label);
  // A parameter's default value reads __dirname: it becomes import.meta.dirname.
  assert.match(await config(`function dir(d = __dirname) { return d; }\nmodule.exports = { env: { D: dir() } };\n`), /function dir\(d = import\.meta\.dirname\)/);
  // A require bound at module scope is the config's own: nothing is added.
  for (const [label, text] of [
    ["a destructured own require", `const { require } = { require: (n) => ({ a: n }) };\nmodule.exports = { env: { A: String(require("x").a) } };\n`],
    ["a parameter named require with a default, read by a later default", `function load(require = (n) => ({ a: n }), data = require("x")) { return data; }\nmodule.exports = { env: { A: String(load().a) } };\n`],
    ["a hoisted var in a block", `{\n  var require = () => ({ a: 3 });\n}\nconst data = require("./data.json");\nmodule.exports = { env: { A: String(data.a) } };\n`],
    ["a function declaration", `function require(name) { return { a: name }; }\nmodule.exports = { env: { A: String(require("x").a) } };\n`],
  ] as const) {
    const out = await config(text);
    assert.doesNotMatch(out, /createRequire/, label);
  }
  // The helper's name is one the file doesn't use.
  const taken = await config(`const __nextToStartCreateRequire = 1;\nconst data = require("./data.json");\nmodule.exports = { env: { A: String(data.a + __nextToStartCreateRequire) } };\n`);
  assert.match(taken, /import \{ createRequire as __nextToStartCreateRequire2 \} from "node:module";\nconst require = __nextToStartCreateRequire2\(import\.meta\.url\);/);
  assert.match(taken, /^const __nextToStartCreateRequire = 1;$/m);
  // require("next/constants") becomes the stand-in only through the free require; a local require keeps its result.
  const local = await config(`function require(name) { return { PHASE_PRODUCTION_BUILD: "mine:" + name }; }\nconst { PHASE_PRODUCTION_BUILD } = require("next/constants");\nmodule.exports = { env: { P: PHASE_PRODUCTION_BUILD } };\n`);
  assert.match(local, /^const \{ PHASE_PRODUCTION_BUILD \} = require\("next\/constants"\);$/m);
  assert.doesNotMatch(local, /src\/start\/next\/constants/);
  // CommonJS-only features and computed targets are flagged, by name and line.
  const { flagged } = await outputOf({ "next.config.js": `const name = process.env.EXTRA ?? "./data.json";\nconst extra = require(name);\nconst lazy = () => import(\`./\${name}\`);\nconst where = require.resolve(name);\nconst main = require.main;\nconst other = module.require("./data.json");\nmodule.exports = { env: { A: String(extra.a), W: where, M: String(Boolean(main)), O: String(other.a), L: String(typeof lazy) } };\n`, "data.json": `{ "a": 1 }\n` });
  const why = (pattern: RegExp) => flagged.filter((f) => f.file === "next.config.js" && pattern.test(f.why)).map((f) => f.line);
  assert.deepEqual(why(/^require\(name\) has a computed target/), [2]);
  assert.deepEqual(why(/^import\(`\.\/\$\{name\}`\) has a computed target/), [3]);
  assert.deepEqual(why(/^require\.resolve\(name\) has a computed target/), [4]);
  assert.deepEqual(why(/uses require\.main/), [5]);
  assert.deepEqual(why(/uses module\.require/), [6]);
  // A literal template, and literal strings, aren't flagged.
  const literal = await outputOf({ "next.config.js": `const a = require(\`./data.json\`);\nconst b = require("./data.json");\nmodule.exports = { env: { A: String(a.a + b.a) } };\n`, "data.json": `{ "a": 1 }\n` });
  assert.ok(!literal.flagged.some((f) => /computed target/.test(f.why)));
});

// for…in/of declares; a module's other spellings are flagged as its dot form is; a branch on the server's phase is flagged.
test("for (var require …) binds require, module's bracket, optional and aliased reads are flagged, and so is the production server's phase", async () => {
  const config = async (text: string) => (await migrate({ "next.config.js": text, "data.json": `{ "a": 1 }\n` }))["app.config.ts"]!;
  // A module-scope var in a for…of is the config's own require: nothing is added (it was, and redeclared it).
  const own = await config(`for (var require of [(name) => ({ a: name })]) {}\nmodule.exports = { env: { A: String(require("x").a) } };\n`);
  assert.doesNotMatch(own, /createRequire/);
  // Inside a function, or a let/const one, binds only there: a free one elsewhere gets the shim, once.
  for (const text of [
    `function pick(list) { for (var require of list) return require; }\nconst data = require("./data.json");\nmodule.exports = { env: { A: String(data.a + pick([1])) } };\n`,
    `let picked;\nfor (const { require } of [{ require: 1 }]) picked = require;\nconst data = require("./data.json");\nmodule.exports = { env: { A: String(data.a + picked) } };\n`,
  ]) {
    const out = await config(text);
    assert.equal(out.match(/^const require = /gm)?.length, 1, text);
  }
  // for (require of …) assigns the free one: it's a reference.
  assert.match(await config(`let x;\nfor (require of []) x = 1;\nmodule.exports = { env: { A: String(x) } };\n`), /const require = __nextToStartCreateRequire\(import\.meta\.url\)/);
  const why = async (text: string, pattern: RegExp) => (await outputOf({ "next.config.js": text, "data.json": `{ "a": 1 }\n` })).flagged.filter((f) => f.file === "next.config.js" && pattern.test(f.why)).map((f) => f.line);
  // module["require"], module?.require, module[`require`], an alias and a destructuring of module: each flagged, by line.
  assert.deepEqual(
    await why(`const a = module["require"]("./data.json");\nconst b = module?.require("./data.json");\nconst c = module[\`require\`]("./data.json");\nconst m = module;\nconst d = m.require("./data.json");\nconst { require: r } = module;\nconst e = module[process.env.K ?? "id"];\nmodule.exports = { env: { A: String(a.a + b.a + c.a + d.a + r) + e } };\n`, /^next\.config uses module/),
    [1, 2, 3, 5, 6, 7],
  );
  assert.ok((await why(`const m = module;\nconst d = m.require("./data.json");\nmodule.exports = { env: { A: String(d.a) } };\n`, /module\.require \(through m\)/)).length === 1);
  // A config that binds its own module isn't CommonJS's.
  assert.deepEqual(await why(`const module = { require: () => ({ a: 1 }) };\nexport default { env: { A: String(module.require("x").a) } };\n`, /^next\.config uses module/), []);
  // PHASE_PRODUCTION_SERVER by constant, member or string: flagged where it's read, not where it's imported.
  const phase = /PHASE_PRODUCTION_SERVER.*won't run/;
  assert.deepEqual(await why(`const { PHASE_PRODUCTION_SERVER, PHASE_DEVELOPMENT_SERVER } = require("next/constants");\nmodule.exports = (phase) => {\n  if (phase === PHASE_PRODUCTION_SERVER) return { env: { P: "server" } };\n  return { env: { P: phase === PHASE_DEVELOPMENT_SERVER ? "dev" : "build" } };\n};\n`, phase), [3]);
  assert.deepEqual(await why(`const constants = require("next/constants");\nmodule.exports = (phase) => ({ env: { P: phase === constants.PHASE_PRODUCTION_SERVER ? "server" : "other" } });\n`, phase), [2]);
  assert.deepEqual(await why(`module.exports = (phase) => {\n  switch (phase) {\n    case "phase-production-server":\n      return { env: { P: "server" } };\n    default:\n      return { env: { P: "other" } };\n  }\n};\n`, phase), [3]);
  assert.deepEqual(await why(`module.exports = (phase) => ({ env: { P: phase } });\n`, phase), []);
});

// A headers() rule naming a header with a param in it isn't sent: flagged at migration, by line.
test("next.config's headers() with a param in a header's name are flagged at migration", async () => {
  const lines = async (text: string) =>
    (await outputOf({ "next.config.js": text })).flagged.filter((f) => f.file === "next.config.js" && /names a header with a param in it/.test(f.why)).map((f) => f.line);
  assert.deepEqual(await lines(`module.exports = {\n  async headers() {\n    return [\n      { source: "/k/:name", headers: [\n        { key: "x-:name", value: "1" },\n        { key: "x-fixed", value: ":name" },\n      ] },\n    ];\n  },\n};\n`), [5]);
  assert.deepEqual(await lines(`module.exports = {\n  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] }];\n  },\n};\n`), []);
});

// rewrites() fallback rules aren't applied yet: flagged at migration, by line, wherever rewrites is written.
test("next.config's rewrites() fallback rules are flagged at migration", async () => {
  const fallbackLines = async (text: string) =>
    (await outputOf({ "next.config.js": text })).flagged.filter((f) => f.file === "next.config.js" && /rewrites\(\) returns `fallback` rules/.test(f.why)).map((f) => f.line);
  assert.deepEqual(await fallbackLines(`module.exports = {\n  async rewrites() {\n    return {\n      beforeFiles: [],\n      fallback: [{ source: "/:path*", destination: "https://old.example/:path*" }],\n    };\n  },\n};\n`), [5]);
  assert.deepEqual(await fallbackLines(`const fallback = [{ source: "/:path*", destination: "/" }];\nmodule.exports = {\n  rewrites: async () => ({ afterFiles: [], fallback }),\n};\n`), [3]);
  assert.deepEqual(await fallbackLines(`async function rewrites() {\n  return { "fallback": [] };\n}\nmodule.exports = { rewrites };\n`), [2]);
  // A fallback anywhere else isn't rewrites'.
  assert.deepEqual(await fallbackLines(`module.exports = {\n  env: { fallback: "x" },\n  async rewrites() {\n    return [{ source: "/a", destination: "/b" }];\n  },\n};\n`), []);
});

test("a CommonJS next.config's __dirname, __filename and require() work in the ES module app.config", async () => {
  const out = (await migrate({ "next.config.js": `const path = require("path");\nconst helper = require("./helper.js");\nmodule.exports = {\n  outputFileTracingRoot: path.join(__dirname, ".."),\n  basePath: require("./site.json").base,\n  env: { FILE: __filename, GREETING: helper.greet() },\n  async headers() {\n    if (process.env.EXTRA) return require("./extra.json");\n    return [];\n  },\n};\n`, "site.json": `{ "base": "" }\n`, "extra.json": `[]\n`, "helper.js": `module.exports = { greet: () => "hi" };\n` }))["app.config.ts"]!;
  // app.config runs only when the app builds, so these are its directory and file, next.config's, as under next build.
  assert.match(out, /path\.join\(import\.meta\.dirname, "\.\."\)/);
  assert.match(out, /FILE: import\.meta\.filename/);
  assert.match(out, /^import \{ createRequire as __nextToStartCreateRequire \} from "node:module";\nconst require = __nextToStartCreateRequire\(import\.meta\.url\);$/m, "a real require, under a name nothing collides with");
  assert.match(out, /^const path = require\("path"\);$/m, "top-level requires stay calls");
  assert.match(out, /^const helper = require\("\.\/helper\.js"\);$/m);
  assert.match(out, /basePath: require\("\.\/site\.json"\)\.base/);
  assert.match(out, /if \(process\.env\.EXTRA\) return require\("\.\/extra\.json"\);/, "lazy and conditional, as before");
  assert.doesNotMatch(out.replace(/^\/\/.*$/gm, ""), /\b__dirname\b|\b__filename\b/);
  // A config that binds require itself (its own function, its own createRequire, a parameter) gets nothing injected.
  for (const [label, file, text] of [
    ["function", "next.config.js", `function require(name) { return { name }; }\nmodule.exports = { env: { X: require("x").name } };\n`],
    ["own createRequire", "next.config.mjs", `import { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);\nconst site = require("./site.json");\nexport default { env: { X: site.name } };\n`],
    ["parameter", "next.config.js", `module.exports = ((require) => ({ env: { X: require("x") } }))((name) => name);\n`],
  ] as const) {
    const config = (await migrate({ [file]: text, "site.json": `{ "name": "own" }\n` }))["app.config.ts"]!;
    assert.doesNotMatch(config, /__nextToStartCreateRequire/, label);
    assert.equal(config.match(/\b(?:function|const|let|var) require\b/g)?.length ?? 0, label === "parameter" ? 0 : 1, `${label}: one require`);
  }
  // A config that declares its own __dirname (an ES module config) keeps it, and gets no require it doesn't use.
  const own = (await migrate({ "next.config.mjs": `import path from "node:path";\nimport { fileURLToPath } from "node:url";\nconst __dirname = path.dirname(fileURLToPath(import.meta.url));\nexport default { outputFileTracingRoot: path.join(__dirname, "..") };\n` }))["app.config.ts"]!;
  assert.match(own, /const __dirname = path\.dirname/);
  assert.match(own, /path\.join\(__dirname, "\.\."\)/);
  assert.doesNotMatch(own, /createRequire|import\.meta\.dirname/);
  // Flags: a require of an ES-module-only package.
  const esm = await outputOf({
    "next.config.js": `const { label } = require("esm-only");\nmodule.exports = { env: { LABEL: label } };\n`,
    "node_modules/esm-only/package.json": JSON.stringify({ name: "esm-only", type: "module", exports: { ".": { import: "./index.js" } } }),
  });
  assert.ok(esm.flagged.some((f) => f.file === "next.config.js" && /requires esm-only, a package with only an ES module entry.*await import\("esm-only"\)/.test(f.why)));
  const dual = await outputOf({
    "next.config.js": `const { label } = require("dual");\nmodule.exports = { env: { LABEL: label } };\n`,
    "node_modules/dual/package.json": JSON.stringify({ name: "dual", type: "module", exports: { ".": { import: "./index.js", require: "./index.cjs" } } }),
  });
  assert.ok(!dual.flagged.some((f) => /only an ES module entry/.test(f.why)), "a package with a require condition isn't flagged");
});

test("route params: pages and layouts read Next.js's encoded items from the matched path, generateMetadata and handlers the decoded ones; a written href the router would spell otherwise stays an href", async () => {
  const out = await migrate({
    "app/page.tsx": `import Link from "next/link";
export default function Home() { return <><Link href="/one/..%2F..">a</Link><Link href="/one/plain">b</Link><Link href="/one/+">c</Link></>; }`,
    "app/one/[slug]/layout.tsx": `export default async function L({ children, params }) { return <div data-p={JSON.stringify(await params)}>{children}</div>; }`,
    "app/one/[slug]/page.tsx": `export async function generateMetadata({ params }) { return { title: (await params).slug }; }
export default async function P({ params }) { return <p>{(await params).slug}</p>; }`,
    "app/(g)/many/[...parts]/page.tsx": `export default async function P({ params }) { return <p>{(await params).parts.join()}</p>; }`,
    "app/optional/[[...parts]]/page.tsx": `"use client"; export default function P({ params }) { return <p>{String(params)}</p>; }`,
    "app/h/[...parts]/route.ts": `export async function GET(request: Request, { params }) { return Response.json(await params); }`,
  });
  const one = out["src/routes/one/$slug/index.tsx"] ?? "";
  assert.match(one, /Page\(\{ params: syncable\(nextParams\(data\.params, data\.path, \[\["slug","param",1\]\], "page"\)\)/);
  assert.match(one, /ReturnType<typeof generateMetadata>\)\(\{ params: syncable\(nextParams\(data\.params, data\.path, \[\["slug","param",1\]\], "metadata"\)\)/);
  assert.match(one, /loader: \(\{ params, location, deps, context \}\) => loadPage\(\{ data: \{ params: params as Record<string, string>, path: location\.pathname,/);
  assert.match(one, /staticData: \{ nextToStartPage: true, nextToStartParams: \[\["slug","param",1\]\], nextToStartSegments: \["one",\["slug"\]\] \}/);
  assert.match(out["src/routes/one/$slug/route.tsx"] ?? "", /loader: \(\{ params, location \}\) => loadLayout\(\{ data: \{ params: params as Record<string, string>, path: location\.pathname \} \}\)/);
  // A route group isn't a URL segment: the splat is the second one.
  assert.match(out["src/routes/(g)/many/$.tsx"] ?? "", /nextParams\(data\.params, data\.path, \[\["parts","splat",1\]\], "page"\)/);
  assert.match(out["src/routes/optional/$.tsx"] ?? "", /const path = useLocation\(\{ select: \(location\) => location\.pathname \}\);/);
  assert.match(out["src/routes/h/$/route.ts"] ?? "", /GET: \(\{ request, params, pathname \}\) => .*nextParams\(params, pathname, \[\["parts","splat",1\]\], "handler"\)/);
  // `<Link to params>` interpolates with encodeURIComponent: `..%2F..` would become `..%252F..` and `+` `%2B`.
  const home = out["app/page.tsx"] ?? "";
  assert.match(home, /<NextLink href="\/one\/\.\.%2F\.\.">/);
  assert.match(home, /<NextLink href="\/one\/\+">/);
  assert.match(home, /<Link to="\/one\/\$slug" params=\{\{ slug: "plain" \}\}>/);
});

test("a proved third-party content compiler wrapper becomes its Vite plugin, with literal options", async () => {
  const migration = {
    "next.config.mts": `import { createMDX as compileDocs } from "fumadocs-mdx/next";
import { createNextStory as compileStories } from "@fumadocs/story/next";
const withDocs = compileDocs({ outDir: ".compiled", configPath: "./docs.config.ts", macro: { include: ["lib/*.ts"] } });
const withStories = compileStories({ tsconfigPath: "./tsconfig.json" });
export default withStories(withDocs({ redirects: async () => [] }));`,
    "node_modules/fumadocs-mdx/package.json": '{"name":"fumadocs-mdx","version":"16.1.5","type":"module","exports":{"./vite":"./vite.js"}}',
    "node_modules/fumadocs-mdx/vite.js": 'function fumadocsMdx(options) { throw Error("must not execute"); }\nexport { fumadocsMdx };',
    "docs.config.ts": 'export default { compiler: "fixture" };',
  };
  const out = await migrate(migration);
  const vite = out["vite.config.ts"] ?? out["vite.config.mts"] ?? "";
  assert.match(vite, /import \{ fumadocsMdx as contentCompiler0 \} from "fumadocs-mdx\/vite"/);
  assert.match(vite, /contentCompiler0\(\{"outDir":"\.compiled","configPath":"\.\/docs.config.ts","macro":\{"include":\["lib\/\*.ts"\]\}\}\)/);
  assert.match(vite, /markdownRscInterop\(rsc\(\)\)/);
  assert.match(vite, /contentCompiler1\(\{"tsconfigPath":"\.\/tsconfig.json"\}\)/);
  assert.ok(vite.indexOf("contentCompiler0(") < vite.indexOf("contentCompiler1("));
  assert.equal(Object.hasOwn(out, "docs.config.ts"), false, "existing source configuration is not recreated or rewritten");
  assert.doesNotMatch(out["app.config.ts"] ?? "", /fumadocs-mdx\/next|@fumadocs\/story\/next/);
  for (const unproved of [
    migration["next.config.mts"].replace('macro: { include: ["lib/*.ts"] }', "macro: makeOptions()"),
    migration["next.config.mts"].replace('fumadocs-mdx/next', 'another-package/next'),
  ]) {
    const changed = { ...migration, "next.config.mts": unproved };
    const refused = await migrate(changed);
    assert.doesNotMatch(refused["vite.config.ts"] ?? refused["vite.config.mts"] ?? "", /fumadocs-mdx\/vite/);
    assert.ok((await outputOf(changed)).dropped.some(flag => flag.key === "withDocs"));
  }
  const legacy = { ...migration,
    "next.config.mts": migration["next.config.mts"].replace(', macro: { include: ["lib/*.ts"] }', ""),
    "node_modules/fumadocs-mdx/package.json": migration["node_modules/fumadocs-mdx/package.json"].replace("16.1.5", "15.0.0"),
    "node_modules/fumadocs-mdx/vite.js": 'async function mdx(config, pluginOptions = {}) { throw Error("must not execute"); }\nexport { mdx as default };',
  };
  const old = await migrate(legacy);
  const oldVite = old["vite.config.ts"] ?? old["vite.config.mts"] ?? "";
  assert.match(oldVite, /import contentCompiler0 from "fumadocs-mdx\/vite"/);
  assert.match(oldVite, /runnerImport as contentCompiler0RunnerImport/);
  assert.match(oldVite, /new URL\("\.\/docs.config.ts", import.meta.url\)/);
  assert.match(oldVite, /resolve: \{ tsconfigPaths: true \}/);
  assert.match(oldVite, /\.module, \{"outDir":"\.compiled","configPath":"\.\/docs.config.ts"\}\)/);
  const legacyMacro = {...legacy, "next.config.mts": migration["next.config.mts"]};
  assert.ok((await outputOf(legacyMacro)).dropped.some(flag=>flag.why.includes("does not support the macro option")));
  const unknown = {...migration, "node_modules/fumadocs-mdx/vite.js": 'throw Error("must not execute"); export default () => null;'};
  assert.ok((await outputOf(unknown)).dropped.some(flag=>flag.why.includes("could not verify the installed Vite entry")));

});

test("an unmatched root uses its direct not-found title through the root layout template", async () => {
  const layout = `export const metadata = { title: { default: "App", template: "%s · App" } };
export default function RootLayout({children}) { return <html><body>{children}</body></html>; }`;
  const boundary = `export const metadata = { title: "Unavailable" };
export default function Missing() { return <h1>Missing</h1>; }`;
  const files = { "app/layout.tsx": layout, "app/not-found.tsx": boundary };
  const root = (await migrate(files))["src/routes/__root.tsx"]!;
  const body = root.match(/head: \((\{ loaderData, matches, match \})\) => \{([\s\S]*?)\n  \},\n  shellComponent/)?.slice(1);
  assert.ok(body, root);
  const head = new Function(body[0]!, "routeHead", "DEFAULT_VIEWPORT", body[1]!);
  const routeHead = () => ({ meta: [{ title: "App" }, { name: "description", content: "keep" }], links: [] });
  const read = (match: { _notFound?: boolean; error?: object }, matches = [match]) =>
    head({ loaderData: { head: { titleTemplate: "%s · App" } }, match, matches }, routeHead, { name: "viewport" }).meta;
  assert.deepEqual(read({ _notFound: true }).filter((tag: object) => "title" in tag), [{ title: "Unavailable · App" }]);
  for (const [match, matches] of [[{}, [{}]], [{ _notFound: true, error: {} }, [{ _notFound: true }]], [{}, [{}, { _notFound: true }]]] as const) {
    assert.deepEqual(read(match, [...matches]).filter((tag: object) => "title" in tag), [{ title: "App" }]);
  }
  const opaque = (await migrate({ ...files, "app/not-found.tsx": boundary.replace('{ title: "Unavailable" }', '{ ...unknown }') }))["src/routes/__root.tsx"]!;
  assert.doesNotMatch(opaque, /const title = "Unavailable"/);
});

test("document attributes after Next's request boundary keep the request read, not arbitrary effects", async () => {
  const layout = (guard: string, parameter = "") => `import { connection as connected } from 'next/server';
import { headers } from 'next/headers';
export default async function Layout({ children }: { children: React.ReactNode }${parameter}) {
  ${guard}
  const locale = (await headers()).get('x-language') === 'fr' ? 'fr' : 'en';
  return <html lang={locale}><body>{children}</body></html>;
}`;
  const positive = await migrate({ "app/layout.tsx": layout("await connected();") });
  const text = positive["app/layout.tsx"]!;
  assert.match(text, /function nextToStartDocumentAttributes[^]*const locale = \(await headers\(\)\)/);
  assert.equal(text.match(/await connected\(\)/g)?.length, 1);
  for (const source of [layout("await connected();", ", connected = async () => {}"), layout("await connected(); console.log('before');"), layout("await connected(console.log('before'));")]) {
    const { flagged } = await outputOf({ "app/layout.tsx": source });
    assert.ok(flagged.some(flag => flag.why.includes("can't be left out or run twice safely")));
  }
});

test("a local initializer sampling an action result gets a replay check, not a state rewrite", async () => {
  const source = `"use client";
import { useActionState as useResult, useState as useLocal } from 'react';
import { reserve } from './reserve';
export function Reservation() {
  const [reply, post] = useResult(reserve, null);
  const [label] = useLocal<string>(reply?.label ?? 'Open');
  const [draft] = useLocal('reply');
  return <form action={post}><button>{label}</button><span>{draft}</span></form>;
}
export function Other({ reply }: { reply: string }) { return useLocal(reply)[0]; }
export function Live() {
  const [reply, post] = useResult(reserve, null);
  return <form action={post}>{reply?.label}</form>;
}`;
  const run = await runFixture(fixtureApp({ "app/reservation.tsx": source,
    "app/reserve.ts": `"use server"; export async function reserve() { return { label: 'Held' }; }` }));
  assert.equal(run.status, "succeeded", run.error);
  const { flagged } = run.output as { flagged: { file: string; line: number; why: string }[] };
  assert.deepEqual(flagged.filter(f => f.file === "app/reservation.tsx" && f.why.includes("useActionState")).map(f => f.line), [6]);
  assert.match(run.changes["src/start/report.json"]!, /form-replay-state/);
  assert.equal(run.changes["app/reservation.tsx"] ?? source, source);
});

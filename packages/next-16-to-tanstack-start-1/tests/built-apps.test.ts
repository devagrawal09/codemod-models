// Migrated apps built and served for real, on tests/tools/built-fixture.mjs: the published CLI
// migrates, Vite builds, and the probes ask the production server. Opt in, since each app installs
// Next.js and then TanStack Start:
//   NEXT_TO_START_HTTP=1 node --test tests/built-apps.test.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { get, type IncomingHttpHeaders, type OutgoingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";


// @ts-expect-error: a plain .mjs module without types
import { bootRace, buildMigrated, buildNext, fetchRetryingConnection, migrateFixture, rawRequest, request, run, setRuntimeFiles, withBuiltServer } from "./tools/built-fixture.mjs";
// @ts-expect-error: a plain .mjs module without types
import { installFixture } from "./tools/fixture-installs.mjs";
// @ts-expect-error: a plain .mjs module without types
import { layoutNotFoundBrowser, layoutNotFoundDocuments, layoutNotFoundFixture, layoutNotFoundHttp } from "./tools/layout-not-found.mjs";
// @ts-expect-error: a plain .mjs module without types
import { paramDifferences, paramNavigation, paramTable, writeParamFixture } from "./tools/param-encoding.mjs";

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

async function builtApp(files: Record<string, string>, check: (dir: string, log: string) => Promise<void>, beforeBuild?: (dir: string) => void | Promise<void>, subdir?: string, beforeMigration?: (dir: string) => void | Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), "next-to-start-built-"));
  const dir = subdir ? join(root, subdir) : root;
  let log = "";
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    installFixture(dir);
    // The fixture as a Next.js app, before it's migrated (Next beside the migration).
    if (beforeMigration) await beforeMigration(dir);
    if (beforeBuild) {
      migrateFixture(dir);
      await beforeBuild(dir);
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
// Synthetic public files Next.js refuses to serve: names with a dot segment, including .well-known.
const publicDotFiles = {
  ".secret": "DOT-SECRET-BYTES\n",
  "sub/.hidden.txt": "DOT-HIDDEN-BYTES\n",
  ".well-known/security.txt": "DOT-WELLKNOWN-BYTES\n",
} as const;
const publicDotPaths = ["/.secret", "/sub/.hidden.txt", "/.well-known/security.txt"] as const;
const publicDotServed = "/.well-known/security.txt";
const publicDotBytes = /DOT-SECRET-BYTES|DOT-HIDDEN-BYTES|DOT-WELLKNOWN-BYTES/;
const documentLayout = `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
const text = (name: string, body = name) => `export default function ${name}() {\n  return <p>${body}</p>;\n}\n`;

// A module importing an image from public/ (through a tsconfig alias) under a proxy that rewrites every unprefixed
// path to /en. Next.js makes the import a build asset under /_next/static/media/, which its matcher leaves out, so
// the page's client module loads and the image serves. vite dev must do the same: /public/logo.png is refused by
// the dev public-file guard, so an imported image gets its own asset URL and only the files modules import do.
test("an image in public/ that a module imports loads in vite dev and the build under a proxy that rewrites every path", options, async () => {
  // Over 4 KB, so the build emits a file rather than a data: URL (Vite's assetsInlineLimit; Next.js never inlines).
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d4944415478da63f8cfc0f01f0005000201" + "5c8a39130000000049454e44ae426082", "hex"), Buffer.alloc(5000)]);
  await builtApp(
    {
      "package.json": manifest("public-import"),
      "tsconfig.json": JSON.stringify({ compilerOptions: { target: "ES2017", lib: ["dom", "esnext"], jsx: "react-jsx", module: "esnext", moduleResolution: "bundler", strict: true, skipLibCheck: true, noEmit: true, esModuleInterop: true, paths: { "@public/*": ["./public/*"] } }, include: ["**/*.ts", "**/*.tsx"] }),
      "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport function proxy(request: NextRequest) {\n  const path = request.nextUrl.pathname;\n  if (path === "/" || path.startsWith("/en")) return NextResponse.next();\n  return NextResponse.rewrite(new URL(\`/en\${path}\`, request.url));\n}\nexport const config = { matcher: ["/((?!api|_next|favicon.ico).*)"] };\n`,
      "app/layout.tsx": documentLayout,
      "app/page.tsx": `import { Logo } from "./logo";\nexport default function Home() {\n  return <Logo />;\n}\n`,
      "app/logo.tsx": `"use client";\nimport logo from "@public/logo.png";\nexport function Logo() {\n  return <img alt="logo" id="logo" src={typeof logo === "string" ? logo : (logo as { src: string }).src} />;\n}\n`,
      "public/logo.png": png as unknown as string,
      "public/admin/secret.png": png as unknown as string,
    },
    async (dir) => {
      const imageOf = (body: string) => body.match(/id="logo" src="([^"]+)"/)?.[1] ?? body.match(/src="([^"]+)" id="logo"/)?.[1];
      await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
        const src = imageOf((await request(origin, "/")).body);
        assert.match(src ?? "", /^\/_next\/static\//, "the build's asset");
        const image = await fetch(new URL(src!, origin));
        assert.deepEqual([image.status, Buffer.from(await image.arrayBuffer()).equals(png)], [200, true]);
      });
      await withBuiltServer(dir, { framework: "dev" }, async (origin: string) => {
        const src = imageOf((await request(origin, "/")).body);
        assert.equal(src, "/_next/static/media/logo.png");
        // The browser loads the importing module, then what it imports: the image's module, then the image.
        const module = (await request(origin, "/app/logo.tsx")).body;
        const imageModule = module.match(/from\s*["']([^"']*public-image[^"']*)["']/)?.[1];
        assert.ok(imageModule, module.slice(0, 400));
        const imported = await request(origin, imageModule!);
        assert.deepEqual([imported.status, /_next\/static\/media\/logo\.png/.test(imported.body)], [200, true]);
        const image = await fetch(new URL(src!, origin));
        assert.deepEqual([image.status, image.headers.get("content-type"), Buffer.from(await image.arrayBuffer()).equals(png)], [200, "image/png", true]);
        // Only what a module imports: not another public file by that prefix, nor public/ by its project path.
        for (const path of ["/_next/static/media/admin/secret.png", "/_next/static/media/LOGO.png", "/public/logo.png", "/public/admin/secret.png", "/public/logo.png?import"]) {
          const response = await fetch(new URL(path, origin));
          assert.ok(response.status !== 200 || !Buffer.from(await response.arrayBuffer()).equals(png), path);
        }
      });
    },
  );
});


test("a signed-out page imports small and large public SVG and PNG through the proxy asset pipeline", options, async () => {
  const vector = (width: number, padding: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="19"><!--${"x".repeat(padding)}--></svg>`;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");
  const wider = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAYAAAAb4BS0AAAADklEQVR4nGP4z8DwH4YBJuYF+2EsXwgAAAAASUVORK5CYII=", "base64");
  const small = vector(23, 1);
  const large = vector(31, 5000);
  await builtApp({
    "package.json": manifest("signed-out-images"),
    "app/layout.tsx": documentLayout,
    "app/login/page.tsx": `import small from "../../public/small.svg";
import large from "../../public/large.svg";
import raster from "../../public/raster.png";
export default function Login() {
  return <main>{[small, large, raster].map(image =>
    <img key={image.src} src={image.src} width={image.width} height={image.height} alt="" />)}</main>;
}`,
    "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export const config = { matcher: ["/((?!_next/static).*)"] };
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/login") return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}`,
    "public/small.svg": small,
    "public/large.svg": large,
    "public/raster.png": png as unknown as string,
    "public/members.svg": vector(41, 0),
  }, async dir => {
    for (const framework of ["start", "dev"] as const) await withBuiltServer(dir, { framework }, async (origin: string) => {
      const page = await request(origin, "/login");
      assert.equal(page.status, 200);
      const tags = page.body.match(/<img\b[^>]+>/g) ?? [];
      assert.equal(tags.length, 3);
      for (const [index, bytes, width, height] of [[0, Buffer.from(small), 23, 19], [1, Buffer.from(large), 31, 19], [2, png, 1, 1]] as const) {
        const tag = tags[index]!;
        const src = /\bsrc="([^"]+)"/.exec(tag)?.[1];
        assert.match(src ?? "", /^\/_next\/static\//, `${framework} asset ${index}`);
        assert.ok(tag.includes(`width="${width}"`) && tag.includes(`height="${height}"`), tag);
        const response = await fetch(new URL(src!, origin), { redirect: "manual" });
        assert.equal(response.status, 200);
        assert.ok(Buffer.from(await response.arrayBuffer()).equals(bytes));
      }
      const sibling = await request(origin, "/members.svg");
      assert.deepEqual([sibling.status, sibling.headers.location], [307, "/login"]);
      if (framework === "dev") {
        const updated = vector(37, 1);
        writeFileSync(join(dir, "public/small.svg"), updated);
        writeFileSync(join(dir, "public/raster.png"), wider);
        const deadline = Date.now() + 10_000;
        let refreshed: string[] = [];
        do {
          await new Promise(resolve => setTimeout(resolve, 150));
          refreshed = (await request(origin, "/login")).body.match(/<img\b[^>]+>/g) ?? [];
        } while ((!refreshed[0]?.includes('width="37"') || !refreshed[2]?.includes('width="3"')) && Date.now() < deadline);
        for (const [index, width, bytes] of [[0, 37, Buffer.from(updated)], [2, 3, wider]] as const) {
          const tag = refreshed[index] ?? "";
          assert.ok(tag.includes(`width="${width}"`), tag);
          const src = /\bsrc="([^"]+)"/.exec(tag)?.[1];
          assert.match(src ?? "", /^\/_next\/static\//);
          const response = await fetch(new URL(src!, origin), { redirect: "manual" });
          assert.ok(Buffer.from(await response.arrayBuffer()).equals(bytes));
        }
      }
    });
  });
});

test("a CommonJS next-intl config resolves translations with a client document body and a typed proxy", options, async () => {
  const pkg = JSON.parse(manifest("intl-document"));
  pkg.type = "commonjs";
  pkg.dependencies["next-intl"] = "4.14.5";
  await builtApp({
    "package.json": JSON.stringify(pkg),
    "next.config.js": `const intl = require("next-intl/plugin");
const origin = key => process.env[key] ?? "missing";
module.exports = intl("src/locale/request.ts")({
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "x-fixture-origin", value: origin("FIXTURE_ORIGIN") }] }];
  },
});`,
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        strict: true, skipLibCheck: true, target: "ES2022", jsx: "react-jsx",
        moduleResolution: "bundler", module: "esnext",
      },
    }),
    "app/layout.tsx": `import { Body } from "./shell";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><Body>{children}</Body></html>;
}`,
    "app/shell.tsx": `"use client";
import { useId } from "react";
export function Body({ children }: { children: React.ReactNode }) {
  const id = useId();
  return <body data-fixture={id}>{children}</body>;
}`,
    "app/[locale]/page.tsx": `import { getTranslations } from "next-intl/server";
export default async function Page() {
  const t = await getTranslations("Home");
  return <h1>{t("title")}</h1>;
}`,
    "proxy.ts": `import intlMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
const localize = intlMiddleware({ locales: ["en", "de"], defaultLocale: "en" });
export function proxy(request: NextRequest) {
  return localize(request);
}
export const config = { matcher: ["/en", "/de"] };
`,
    "src/locale/request.ts": `import { getRequestConfig } from "next-intl/server";
export default getRequestConfig(async ({ requestLocale }) => {
  const locale = (await requestLocale) || "en";
  return { locale, messages: { Home: { title: locale === "de" ? "Guten Tag" : "Hello" } } };
});`,
  }, async dir => {
    run(dir, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"]);
    await withBuiltServer(dir, { ready: "/de" }, async origin => {
      const localized = await request(origin, "/de");
      assert.equal(localized.status, 200);
      assert.equal(localized.headers["x-fixture-origin"], "missing");
      assert.match(localized.body, /<body data-fixture="[^"]+">/);
      assert.match(localized.body, /<h1>Guten Tag<\/h1>/);
      assert.equal(localized.body.match(/<body\b/g)?.length, 1);
    });
  });
});

test("App Router handlers and metadata routes use the Next react-server exports", options, async () => {
  const root = mkdtempSync(join(tmpdir(), "route-react-server-"));
  const isolated = mkdtempSync(join(tmpdir(), "route-react-server-output-"));
  try {
    const pkg = JSON.parse(manifest("route-react-server"));
    pkg.dependencies.next = "16.4.6";
    Object.assign(pkg.dependencies, { "next-intl": "4.14.5", "fixture-conditions": "file:./fixture-conditions" });
    const files = {
      "package.json": JSON.stringify(pkg),
      ".gitignore": "node_modules\n.next\n.output\n",
      "next.config.mjs": `import plugin from "next-intl/plugin";\nexport default plugin()({});`,
      "i18n/request.ts": `import { getRequestConfig } from "next-intl/server";\nexport default getRequestConfig(async () => ({locale: "en", messages: {App: {name: "hello"}}}));`,
      "fixture-conditions/package.json": JSON.stringify({ name: "fixture-conditions", version: "1.0.0", type: "module", exports: { ".": { "react-server": "./rsc.js", default: "./default.js" } } }),
      "fixture-conditions/rsc.js": `export const condition = "react-server";`,
      "fixture-conditions/default.js": `export const condition = "default";`,
      "fixture-conditions/index.d.ts": `export const condition: string;`,
      "app/layout.tsx": documentLayout,
      "singleton.ts": `import { condition } from "fixture-conditions";
let registration = "not-registered";
export const instance = crypto.randomUUID();
export function registerSingleton() { registration = "registered:" + condition; }
export function readSingleton() { return registration; }`,
      "counter.ts": `let count = 0; export function bump() { return ++count; }`,
      "instrumentation.ts": `import { condition } from "fixture-conditions";
import { registerSingleton, readSingleton, instance } from "./singleton";
export async function register() {
  await new Promise(resolve => setTimeout(resolve, 1500));
  registerSingleton();
  process.env.FIXTURE_REGISTER_COMPLETE = "yes";
  console.error("fixture-startup: " + readSingleton() + "; instance=" + instance);
}`,
      "app/action.ts": `"use server";
import { condition } from "fixture-conditions";
import { headers } from "next/headers";
import { readSingleton, instance } from "../singleton";
export async function action(_form?: FormData) {
  return "fixture-action=" + condition + ";" + readSingleton() + ";" + ((await headers()).get("x-fixture-auth") ?? "absent") + ";" + instance;
}`,
      "app/client-marker.tsx": `"use client";
export default function ClientMarker() { return <p>client-boundary-ok</p>; }`,
      "app/page.tsx": `import "server-only";
import { headers } from "next/headers";
import { action } from "./action";
import ClientMarker from "./client-marker";
import { readSingleton, instance } from "../singleton";
export default async function Page() {
  const auth = (await headers()).get("x-fixture-auth") ?? "absent";
  return <><p id="condition">{await action()}</p><p id="page-singleton">{readSingleton()}</p><p id="page-auth">{auth}</p><p id="page-instance">{instance}</p>
    <p id="startup-complete">{process.env.FIXTURE_REGISTER_COMPLETE}</p><ClientMarker />
    <form action={action as unknown as (data: FormData) => Promise<void>}><button>Submit</button></form></>;
}`,
      "app/api/message/route.ts": `import "server-only";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { readSingleton, instance } from "../../../singleton";
import { bump } from "../../../counter";
export async function GET() {
  const t = await getTranslations({ locale: "en", namespace: "App" });
  const h = await headers();
  return Response.json({ message: t("name"), request: h.get("x-fixture"), singleton: readSingleton(), count: bump(), auth: h.get("x-fixture-auth") ?? "absent", instance });
}`,
      "app/webapp.webmanifest/route.ts": `import { condition } from "fixture-conditions";\nexport function GET() { return Response.json({ name: condition }); }`,
      "app/manifest.ts": `import { condition } from "fixture-conditions";\nexport default function manifest() { return { name: condition }; }`,
      "app/robots.ts": `import { condition } from "fixture-conditions";\nexport default function robots() { return { rules: { userAgent: "*", allow: "/" + condition } }; }`,
      "app/sitemap.ts": `import { condition } from "fixture-conditions";\nexport default function sitemap() { return [{ url: "https://fixture.example/" + condition }]; }`,
      "public/probe.txt": "asset-marker",
      "proxy.ts": `import { type NextRequest, NextResponse } from "next/server";
import { condition } from "fixture-conditions";
import { readSingleton, instance } from "./singleton";
import { bump } from "./counter";
export const config = { matcher: ["/((?!_next).*)"] };
export function proxy(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("overrides");
  const options = { request: { headers: new Headers(request.headers) } };
  const op = request.nextUrl.searchParams.get("op");
  if (op === "remove" || op === "untrusted") options.request.headers.delete("x-fixture-auth");
  else if (op === "set" || op === "replace") options.request.headers.set("x-fixture-auth", "server-" + op);
  const target = new URL(request.nextUrl.pathname + request.nextUrl.search, "http://" + request.headers.get("host"));
  target.searchParams.set("rewritten", "yes");
  const response = mode === "rewrite" && !request.nextUrl.searchParams.has("rewritten")
    ? NextResponse.rewrite(target, options) : NextResponse.next(options);
  if (mode) response.headers.set("x-fixture-checked", request.method + ":" + mode);
  response.headers.set("x-proxy-condition", condition);
  response.headers.set("x-proxy-singleton", readSingleton());
  response.headers.set("x-proxy-instance", instance);
  response.headers.set("x-proxy-startup", process.env.FIXTURE_REGISTER_COMPLETE ?? "pending");
  if (request.headers.has("x-fixture")) response.headers.set("x-proxy-count", String(bump()));
  return response;
}`,
      "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, noImplicitAny: false, moduleResolution: "bundler", module: "esnext", jsx: "react-jsx" } }),
    };
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), body);
    }
    const rows = [
      ["/api/message", /"message":"hello","request":"request-marker"/],
      ["/probe.txt", /asset-marker/],
      ["/api/message", /"message":"hello","request":"request-marker"/],
      ["/webapp.webmanifest", /"name":"react-server"/],
      ["/manifest.webmanifest", /"name":"react-server"/],
      ["/robots.txt", /Allow: \/react-server/],
      ["/sitemap.xml", /<loc>https:\/\/fixture\.example\/react-server<\/loc>/],
      ["/", /<p id="condition">fixture-action=react-server;[^<]+<\/p>/],
    ] as const;
    const measure = async (origin: string, observe: (role: string, id: unknown) => void) => {
      const results = [];
      for (const [path, marker] of rows) {
        const response = await request(origin, path, { headers: { "x-fixture": "request-marker" } });
        observe(path === "/probe.txt" ? "public proxy" : "proxy", response.headers["x-proxy-instance"]);
        if (path === "/api/message" && response.status === 200) observe("handler", JSON.parse(response.body).instance);
        if (path === "/") {
          assert.match(response.body, /<p id="startup-complete">yes<\/p>/, "process-wide startup effect is visible");
          observe("page", response.body.match(/<p id="page-instance">([^<]+)<\/p>/)?.[1]);
          observe("render action", response.body.match(/<p id="condition">fixture-action=react-server;[^;]+;[^;]+;([^<]+)<\/p>/)?.[1]);
        }
        const consumer = path === "/api/message" && response.status === 200
          ? (({ singleton, count }) => [singleton, count])(JSON.parse(response.body))
          : path === "/" ? [
            response.body.match(/<p id="condition">fixture-action=react-server;([^;<]+)/)?.[1],
            response.body.match(/<p id="page-singleton">([^<]+)<\/p>/)?.[1],
          ] : null;
        results.push([path, response.status, marker.test(response.body), response.headers["x-proxy-condition"],
          response.headers["x-proxy-singleton"], response.headers["x-proxy-count"], consumer]);
      }
      return results;
    };
    const overrides = [
      ["next", "set", undefined, "server-set"],
      ["next", "replace", "client-marker", "server-replace"],
      ["next", "remove", "client-marker", "absent"],
      ["rewrite", "set", undefined, "server-set"],
      ["rewrite", "replace", "client-marker", "server-replace"],
      ["rewrite", "remove", "client-marker", "absent"],
      ["next", "untrusted", "untrusted-client-value", "absent"],
    ] as const;
    const probe = async (origin: string, framework: string, observe: (role: string, id: unknown) => void) => {
      const identity = await measure(origin, observe);
      const results = [];
      for (const [mode, op, incoming, expected] of overrides) {
        const query = `?overrides=${mode}&op=${op}`;
        const headers: Record<string, string> = { "x-fixture": "request-marker" };
        if (incoming) headers["x-fixture-auth"] = incoming;
        const page = await request(origin, "/" + query, { headers });
        const api = await request(origin, "/api/message" + query, { headers });
        assert.equal(page.status, 200, `${framework} page ${query}`);
        assert.equal(api.status, 200, `${framework} handler ${query}`);
        assert.match(page.body, /client-boundary-ok/);
        const seenPage = page.body.match(/<p id="page-auth">([^<]+)<\/p>/)?.[1];
        const seenRenderAction = page.body.match(/<p id="condition">fixture-action=react-server;[^;]+;([^;]+);[^<]+<\/p>/)?.[1];
        const seenApi = JSON.parse(api.body).auth;
        const actionRef = /\$ACTION_ID_([^"]+)"/.exec(page.body)?.[1];
        assert.ok(actionRef, `${framework} page did not advertise a server action`);
        const actionHeaders = { ...headers, origin, "sec-fetch-site": "same-origin" };
        let action: Response;
        if (framework === "Next") {
          action = await request(origin, "/" + query, {
            method: "POST", body: "[]",
            headers: { ...actionHeaders, "next-action": actionRef, "content-type": "text/plain", accept: "text/x-component" },
          });
        } else {
          const id = /^next-to-start:\d+:([A-Za-z0-9_-]+)#invoke$/.exec(actionRef)?.[1];
          assert.ok(id, `unexpected Start action reference ${actionRef}`);
          const form = new FormData();
          form.set("$next-to-start:action-args", JSON.stringify({ at: 0, args: [null] }));
          action = await request(origin, "/_serverFn/" + id, {
            method: "POST", body: form,
            headers: { ...actionHeaders, "x-next-to-start-page": "/" + query, "x-tsr-serverFn": "true" },
          });
        }
        const rpc = /fixture-action=(react-server);([^;"]+);(server-set|server-replace|absent);([\da-f-]+)/.exec(action.body);
        assert.equal(action.status, 200, `${framework} action ${query}: ${action.body.slice(0, 450)}`);
        assert.deepEqual([seenPage, seenApi, seenRenderAction, rpc?.[3], action.headers["x-fixture-checked"]],
          [expected, expected, expected, expected, `POST:${mode}`], `${framework} ${query}`);
        observe("posted action", rpc?.[4]);
        results.push([mode, op, seenPage, seenApi, seenRenderAction, rpc?.[3], action.headers["x-fixture-checked"], rpc?.[2]]);
      }
      return { identity, overrides: results };
    };
    const compare = async (dir: string, framework: "next" | "start" | "dev", label: string) => {
      let logs = "";
      const instances = new Map<string, Set<string>>();
      const observe = (role: string, id: unknown) => {
        assert.equal(typeof id, "string", `${label} ${role} reported an instance`);
        const roles = instances.get(id as string) ?? new Set<string>();
        roles.add(role);
        instances.set(id as string, roles);
      };
      const result = await withBuiltServer(dir, { framework, ready: "/probe.txt", readyTimeout: 60_000, onServerLog: (log: string) => { logs += log; } }, async (
        origin: string, { firstResponse }: { firstResponse: { status: number; body: string; headers: Headers } },
      ) => {
        // No page or handler warms up the app first. Sample the flag in the
        // proxy itself, not when the parent process happens to receive a log.
        const firstPublic = [firstResponse.status, firstResponse.body, firstResponse.headers.get("x-proxy-startup")];
        console.error(`first covered public ${label}:`, JSON.stringify(firstPublic));
        assert.deepEqual(firstPublic, [200, "asset-marker", "yes"], `${label} first covered public request`);
        observe("public proxy", firstResponse.headers.get("x-proxy-instance"));
        return probe(origin, label, observe);
      });
      const startup = [...logs.matchAll(/fixture-startup: registered:(react-server|default); instance=([\da-f-]+)/g)];
      assert.equal(startup.length, 1, `${label} register ran once`);
      assert.equal(startup[0]![1], framework === "next" ? "react-server" : "default", `${label} register export condition`);
      observe("register", startup[0]![2]);
      const groups = [...instances.values()].map(roles => [...roles].sort()).sort();
      console.error(`react-server ${label}:`, JSON.stringify({ ...result, groups, startup: startup[0]![0].split(";")[0] }));
      return { ...result, groups };
    };
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    run(root, process.execPath, ["node_modules/next/dist/bin/next", "build"]);
    const next = await compare(root, "next", "Next");
    const invalidHandler = (check: () => void) => {
      const route = join(root, "app/api/message/route.ts");
      const valid = readFileSync(route, "utf8");
      try {
        writeFileSync(route, valid.replace(/^import ["'](?:@tanstack\/react-start\/)?server-only["'];?/m, `import "client-only";`));
        check();
      } finally {
        writeFileSync(route, valid);
      }
    };
    invalidHandler(() => {
      const bad = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
        cwd: root, encoding: "utf8", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
      });
      assert.notEqual(bad.status, 0, "Next denies a client-only module in the handler");
      assert.match(bad.stdout + bad.stderr, /client-only.*(?:Server Component|Client Component)/is);
    });
    rmSync(join(root, ".next"), { recursive: true, force: true });
    migrateFixture(root);
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    const built = viteBuild(root);
    assert.equal(built.status, 0, built.log);
    const start = await compare(root, "start", "Start");
    cpSync(join(root, ".output"), join(isolated, ".output"), { recursive: true, dereference: true });
    const copied = await compare(isolated, "start", "isolated");
    const dev = await compare(root, "dev", "Vite dev");
    for (const result of [next, start, copied, dev])
      for (const [path, status, matched, proxy, singleton, , consumer] of result.identity) {
        assert.deepEqual([status, matched, proxy, singleton], [200, true, "react-server", "not-registered"], String(path));
        if (Array.isArray(consumer)) assert.equal(consumer[0], "not-registered", String(path));
      }
    // Next's proxy and handler have independent module counters. Start shares
    // the RSC counter across normal requests and the Nitro public-asset path.
    const counts = ({ identity }: typeof next) => identity.slice(0, 3).map(row => [row[5], Array.isArray(row[6]) ? row[6][1] : null]);
    assert.deepEqual(counts(next), [["1", 1], ["2", null], ["3", 2]]);
    assert.deepEqual(counts(start), [["1", 2], ["3", null], ["4", 5]]);
    assert.deepEqual(next.groups, [["handler"], ["page", "posted action", "render action"], ["proxy", "public proxy"], ["register"]]);
    assert.deepEqual(start.groups, [["handler", "page", "posted action", "proxy", "public proxy", "render action"], ["register"]]);
    assert.deepEqual(copied, start, "isolated Start");
    assert.deepEqual(dev, start, "Vite dev");
    assert.deepEqual(start.overrides, next.overrides, "request override parity (including actual action POSTs)");
    invalidHandler(() => {
      const bad = viteBuild(root);
      assert.notEqual(bad.status, 0, "Start denies a client-only module in the handler");
      assert.match(bad.log, /Import denied in server environment[^]*client-only/);
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(isolated, { recursive: true, force: true });
  }
});

test("forwarded headers match Next's Node defaults at both the proxy and the handler", options, async () => {
  const fields = ["for", "host", "port", "proto"] as const;
  // Fetch rewrites Host, so send the exact wire headers this test compares.
  const send = (url: URL, headers: OutgoingHttpHeaders) =>
    new Promise<{ status: number | undefined; headers: IncomingHttpHeaders; body: string }>((done, fail) => {
      const req = get(url, { headers, timeout: 15000 }, response => {
        let body = "";
        response.setEncoding("utf8").on("data", chunk => { body += chunk; });
        response.on("end", () => done({ body, headers: response.headers, status: response.statusCode }));
        response.on("error", fail);
      });
      req.on("timeout", () => req.destroy(new Error("forwarded header request timed out")));
      req.on("error", fail);
    });
  const forwarded = (peer: string, host: string, port: string, proto: string) => ({
    "x-forwarded-for": peer, "x-forwarded-host": host, "x-forwarded-port": port, "x-forwarded-proto": proto,
  });
  await builtApp({
    "package.json": manifest("forwarded-headers"),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home"),
    "app/api/see/route.ts": `export function GET(request: Request) { return Response.json(Object.fromEntries([...request.headers].filter(([key]) => key.startsWith("x-forwarded-")))); }`,
    "public/test.txt": "public",
    "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  for (const key of ${JSON.stringify(fields)}) {
    const value = request.headers.get("x-forwarded-" + key);
    response.headers.set("x-proxy-saw-" + key, value === "" ? "empty" : value ?? "absent");
  }
  return response;
}`,
  }, async (dir) => {
    for (const framework of ["start", "dev"]) await withBuiltServer(dir, { framework }, async (origin: string) => {
      const { host, port } = new URL(origin);
      const supplied = forwarded("192.0.2.11, 192.0.2.12", "edge.test", "9443", "https");
      const proxy = forwarded("192.0.2.20", "front.test", "443", "https");
      const lan = framework === "dev" ? "labhost.localhost" : "labhost.test";
      const internal = framework === "dev" ? "internal.localhost" : "internal.test";
      // Measured with Next 16.4.6 on loopback HTTP, including a real loopback reverse proxy:
      // request              forwarded-for         host           port           proto
      // direct               127.0.0.1             Host           listener       http
      // direct w/ LAN Host   127.0.0.1             LAN Host       listener       http
      // direct supplied      supplied (unchanged)  supplied       supplied       supplied
      // direct partial       127.0.0.1             LAN Host       listener       supplied
      // direct empty         empty                 empty          empty          empty
      // proxied              proxy-supplied        proxy-supplied proxy-supplied proxy-supplied
      const cases = [
        [{}, forwarded("127.0.0.1", host, port, "http")],
        [{ host: lan }, forwarded("127.0.0.1", lan, port, "http")],
        [{ host: `${lan}:${port}`, ...supplied }, supplied],
        [{ host: lan, "x-forwarded-proto": "https" }, forwarded("127.0.0.1", lan, port, "https")],
        [forwarded("", "", "", ""), forwarded("", "", "", "")],
        [{ host: `${internal}:${port}`, ...proxy }, proxy],
      ] as const;
      for (const [headers, expected] of cases) for (const path of ["/api/see", "/test.txt"]) {
        const response = await send(new URL(path, origin), headers);
        assert.equal(response.status, 200, `${framework} ${path}`);
        if (path === "/api/see") assert.deepEqual(JSON.parse(response.body), expected);
        for (const key of fields) assert.equal(response.headers[`x-proxy-saw-${key}`], expected[`x-forwarded-${key}`] || "empty", `${framework} ${path}: ${key}`);
      }
    });
  });
});

test("skipTrailingSlashRedirect keeps incoming slashes even without basePath", options, async () => {
  await builtApp({
    "package.json": manifest("skip-unmounted-slash"),
    "next.config.mjs": "export default { skipTrailingSlashRedirect: true };",
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home"),
    "app/about/page.tsx": text("About", "slash page"),
  }, dir => withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
    // Next 16.4.6: /about and /about/?q=1 both return the page with 200.
    for (const path of ["/about", "/about/?q=1"]) {
      const response = await request(origin, path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.location, undefined, path);
      assert.match(response.body, /slash page/, path);
    }
  }));
});

test("with the slash redirect disabled, exact and subtree proxy matchers agree with Next", options, async () => {
  const paths = ["/admin", "/admin/", "/admin/x", "/admin/x/"];
  for (const matcher of ["/admin", "/admin/:path*"]) {
    const dir = mkdtempSync(join(tmpdir(), "next-to-start-slash-matcher-"));
    try {
      const files = {
        "package.json": manifest("slash-matcher"),
        "next.config.mjs": "export default { skipTrailingSlashRedirect: true };",
        "app/layout.tsx": documentLayout,
        "app/page.tsx": text("Home"),
        "app/admin/page.tsx": text("Admin", "MATCHER-PAGE"),
        "app/admin/x/page.tsx": text("Child", "MATCHER-PAGE"),
        "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.headers.set("x-proxy-path", request.nextUrl.pathname);
  return response;
}
export const config = { matcher: [${JSON.stringify(matcher)}] };`,
      };
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), content);
      }
      const rows: Record<string, unknown[]> = {};
      for (const framework of ["next", "start"]) {
        if (framework === "next") buildNext(dir);
        else buildMigrated(dir);
        await withBuiltServer(dir, { framework, exactNextNetwork: framework === "next" }, async (origin: string) => {
          rows[framework] = [];
          for (const path of paths) {
            const result: Response = await request(origin, path);
            const seen = result.headers["x-proxy-path"] ?? null;
            const location = result.headers.location ? new URL(result.headers.location, origin).pathname : null;
            const row = [path, result.status, seen, location, result.body.includes("MATCHER-PAGE")];
            console.log("slash matcher", framework, matcher, JSON.stringify(row));
            rows[framework].push(row);
          }
        });
      }
      assert.deepEqual(rows.next, paths.map((path, index) =>
        index < 2 || matcher.endsWith(":path*") ? [path, 307, path, "/login", false] : [path, 200, null, null, true]), matcher);
      assert.deepEqual(rows.start, rows.next, matcher);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("live page cache control is private; route handlers and static assets keep distinct policies", options, async () => {
  await builtApp({
    "package.json": manifest("cache-policy"),
    "next.config.mjs": `export default { async headers() { return [{ source: "/explicit", headers: [{ key: "Cache-Control", value: "private, max-age=13" }] }]; } };`,
    "app/layout.tsx": documentLayout,
    "app/page.tsx": `import { headers } from "next/headers";
export default async function Home() { await headers(); return <p>live page</p>; }`,
    "app/explicit/page.tsx": text("Explicit"),
    "app/api/plain/route.ts": `export function GET() { return new Response("plain"); }`,
    "app/api/html/route.ts": `export function GET() { return new Response("<p>handler</p>", { headers: { "Content-Type": "text/html" } }); }`,
    "app/api/explicit/route.ts": `export function GET() { return new Response("explicit", { headers: { "Cache-Control": "private, max-age=13" } }); }`,
    "public/test.txt": "public",
    "proxy.ts": `import { NextResponse } from "next/server"; export function proxy() { return NextResponse.next(); }`,
  }, dir => withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
    // Measured Next 16.4.6: dynamic page private/no-store, unannotated handler unset,
    // explicit handler unchanged, public max-age=0, hashed public/immutable.
    const page = await request(origin, "/");
    assert.equal(page.status, 200);
    assert.equal(page.headers["cache-control"], "private, no-cache, no-store, max-age=0, must-revalidate");
    const hashed = page.body.match(/(?:src|href)="(\/_next\/static\/[^"]+\.js)"/)?.[1];
    assert.ok(hashed);
    for (const [path, cache] of [
      ["/explicit", "private, max-age=13"], ["/api/plain", undefined], ["/api/html", undefined],
      ["/api/explicit", "private, max-age=13"], ["/test.txt", "public, max-age=0"],
      [hashed, "public, max-age=31536000, immutable"],
    ] as const) {
      const response = await request(origin, path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers["cache-control"], cache, path);
    }
  }));
});

test("layout and page not-found preserve the same shells as Next", options, async () => {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-layout-not-found-"));
  const checkDisk = () => {
    if (process.platform !== "darwin") return;
    const disk = spawnSync("df", ["-g", dir], { encoding: "utf8" });
    assert.equal(disk.status, 0, disk.stderr);
    assert.ok(Number(disk.stdout.trim().split("\n").at(-1)!.trim().split(/\s+/)[3]) >= 22, "need 22 GiB free before install/build");
  };
  try {
    const fixture: Record<"rows" | "metaRows" | "guardRows" | "unmatchedRows" | "paramRows" | "otherRows", string[]> & { files: Record<string, string> } = layoutNotFoundFixture();
    const { files, rows, metaRows, guardRows, unmatchedRows, paramRows, otherRows } = fixture;
    // Pages below a throwing layout: Start stops at the layout (see expectedGuarded).
    const blockedRows = [...metaRows, "/d/bad", "/d/a%2Fbad", "/rq/x"];
    // Answered exactly as Next answers them: a layout's own URL, any URL no page serves under a
    // throwing layout, a dynamic layout's encoded params, a handler under a throwing layout, and
    // required catch-alls' bare URLs.
    const exactRows = [...guardRows, ...unmatchedRows, ...paramRows.filter((path) => !blockedRows.includes(path)), ...otherRows.filter((path) => !blockedRows.includes(path) && path !== "/gerr/leaf")];
    const newRows = [...blockedRows, ...exactRows, "/gerr/leaf"];
    // Client navigation (Next.js's documented gap: an escaped "/" in a param, docs/param-encoding-followup.md).
    const navigationRows = [...blockedRows.filter((path) => path !== "/d/a%2Fbad"), ...guardRows, ...unmatchedRows, "/d/a%20b", "/rq", "/rp"];
    // The fixture's layouts, pages and handlers print RAN:<what> as they run (one request at a time).
    let serverLog = "";
    const onServerLog = (text: string) => { serverLog += text; };
    const log = () => serverLog;
    // A failure says which step and server it came from, with what the server printed.
    const step = async <T,>(name: string, work: () => Promise<T>): Promise<T> => {
      const from = serverLog.length;
      try {
        return await work();
      } catch (error) {
        console.error(`[layout not-found] ${name} failed; the server printed:\n${serverLog.slice(from).slice(-6000)}`);
        throw error;
      }
    };
    const pkg = JSON.parse(manifest("layout-not-found"));
    pkg.devDependencies.playwright = "1.65.1";
    for (const [path, content] of Object.entries({ ...files, "package.json": JSON.stringify(pkg) })) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content as string);
    }
    checkDisk();
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    checkDisk();
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    checkDisk();
    run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
    const baseline = await withBuiltServer(dir, { framework: "next", exactNextNetwork: true, onServerLog }, (origin: string) => step("Next 16.2", async () => {
      const http = await layoutNotFoundHttp(origin, rows);
      console.log("Next 16.2 layout not-found HTTP", JSON.stringify(http));
      const browser = await layoutNotFoundBrowser(dir, origin, http, "next");
      console.log("Next 16.2 layout not-found navigation", JSON.stringify(browser));
      assert.deepEqual(browser["/grouped"].markers, ["root", "protected", "missing:protected"]);
      assert.equal(browser["/grouped"].data, "parent-data");
      assert.equal(http["/grouped"].status, 404);
      const guarded = await layoutNotFoundHttp(origin, newRows, log);
      console.log("Next 16.2 throwing-layout metadata and own-URL HTTP", JSON.stringify(guarded));
      // A throwing layout's own URL (no page under it) is Next's root 404: nothing of the layout runs.
      for (const path of guardRows) assert.deepEqual(
        { status: guarded[path].status, markers: guarded[path].markers, ran: guarded[path].ran, secretRecord: guarded[path].secretRecord },
        { status: 404, markers: ["root", "missing:root"], ran: [], secretRecord: false }, `Next ${path}`);
      // So is any URL no page serves under a throwing layout, whatever the router can match for it.
      for (const path of unmatchedRows) assert.deepEqual(
        { status: guarded[path].status, markers: guarded[path].markers, ran: guarded[path].ran, secretRecord: guarded[path].secretRecord },
        { status: 404, markers: ["root", "missing:root"], ran: [], secretRecord: false }, `Next ${path}`);
      // Below it, Next runs the layout's generateMetadata and sends that title with the 404.
      for (const path of metaRows) assert.match(guarded[path].title ?? "", /^BLOCKED-LAYOUT-TITLE-/, `Next ${path}`);
      // A dynamic layout, its metadata and its page get the param as Next spells each.
      assert.deepEqual(guarded["/d/a%2Fb"].values, ["layout:a%2Fb", "page:a%2Fb"]);
      assert.deepEqual(guarded["/d/a%2Fb"].ran, ["guard:d:a%252Fb", "meta:d:a%2Fb", "page:d:a%252Fb", "parent:d"]);
      // A route handler under a throwing layout runs without the layout.
      assert.deepEqual([guarded["/rh/api"].plain, guarded["/rh/api"].ran], ["RH-HANDLER", ["handler:rh"]]);
      // A guard that fails with an error: Next still ran the layout's metadata and the page.
      assert.ok(guarded["/gerr/leaf"].ran.includes("meta:gerr"), "Next /gerr/leaf");
      const documents = await layoutNotFoundDocuments(dir, origin, blockedRows, "next");
      console.log("Next 16.2 throwing-layout documents", JSON.stringify(documents));
      const navigation = await layoutNotFoundBrowser(dir, origin, Object.fromEntries(navigationRows.map((path) => [path, guarded[path]])), "next");
      console.log("Next 16.2 throwing-layout navigation", JSON.stringify(navigation));
      return { http, browser, guarded, documents, navigation };
    }));
    // On these hard 404s Next can send an empty __next_error__ document, then
    // render the actual boundary and shell from Flight. Require Start to put
    // that shell in the HTML, with the hard request's status and metadata.
    const expectedHttp = Object.fromEntries(rows.map((path: string) => [path, {
      ...baseline.http[path],
      markers: baseline.browser[path].markers,
      data: baseline.browser[path].data,
    }]));
    const expectedBrowser = { ...baseline.browser,
      // Next also reads descendant page metadata during Flight navigation.
      // Start deliberately does not run below a failed beforeLoad guard.
      "/dynamic/missing": { ...baseline.browser["/dynamic/missing"], title: baseline.http["/dynamic/missing"].title },
    };
    // The throwing-layout rows. A layout's own URL: exactly Next's answer, nothing of the layout run or
    // sent. A page below it: Next's status, its title from the layout's metadata and, from the
    // hydrated document, its shell. Start never runs the blocked page or its metadata, nor sends its
    // data or the layout's (Next does); in nested throwing layouts it stops at the outer one, so the
    // title is the outer layout's where Next's is the inner's.
    const expectedGuarded = Object.fromEntries(newRows.map((path) => {
      const next = baseline.guarded[path];
      if (exactRows.includes(path)) return [path, next];
      // A guard failing with an error stops there: the layout's metadata and the page don't run.
      // (Next also marks its 500 noindex; Start does not: a separate, existing difference.)
      if (path === "/gerr/leaf") return [path, { ...next, markers: ["root"], title: null, noindex: false, ran: ["guard:gerr"], blockedData: false }];
      const markers: string[] = baseline.documents[path].markers;
      // What Start runs of what Next ran: not the page or its metadata, not an inner throwing
      // layout, and the parent only when its shell is shown.
      const ran = next.ran.filter((name: string) => !name.startsWith("page") && !name.includes("-inner")
        && (markers.includes("parent") || !name.startsWith("parent:")));
      const id = path.split("/")[1] ?? "";
      const title = id === "meta-nested" ? `BLOCKED-LAYOUT-TITLE-${id} SECRET-RECORD-${id}` : next.title;
      return [path, { ...next, markers, data: baseline.documents[path].data, title, ran, blockedData: false }];
    }));
    // Unmatched addresses load the root 404 document on both sides. Below a throwing layout
    // Next shows the blocked page's title, which Start never computes.
    const expectedNavigation = Object.fromEntries(navigationRows.map((path) => [path, blockedRows.includes(path)
      ? { ...baseline.navigation[path], title: expectedGuarded[path].title } : baseline.navigation[path]]));
    checkDisk();
    migrateFixture(dir);
    checkDisk();
    run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
    await withBuiltServer(dir, { framework: "start", onServerLog }, (origin: string) => step("built Start", async () => {
      const http = await layoutNotFoundHttp(origin, rows);
      console.log("Start layout not-found HTTP", JSON.stringify(http));
      assert.deepEqual(http, expectedHttp, "built HTTP");
      assert.deepEqual(await layoutNotFoundBrowser(dir, origin, baseline.http, "start"), expectedBrowser, "built client navigation");
      const guarded = await layoutNotFoundHttp(origin, newRows, log);
      console.log("Start throwing-layout metadata and own-URL HTTP", JSON.stringify(guarded));
      assert.deepEqual(guarded, expectedGuarded, "built throwing-layout HTTP");
      const navigation = await layoutNotFoundBrowser(dir, origin, Object.fromEntries(navigationRows.map((path) => [path, expectedGuarded[path]])), "start");
      assert.deepEqual(navigation, expectedNavigation, "built throwing-layout client navigation");
    }));
    // Vite dev compiles each route on its first request; on a busy machine that can take long.
    const cold = { timeout: 120_000 };
    await withBuiltServer(dir, { framework: "dev", onServerLog }, (origin: string) => step("vite dev", async () => {
      assert.deepEqual(await layoutNotFoundHttp(origin, rows, undefined, cold), expectedHttp, "dev HTTP");
      assert.deepEqual(await layoutNotFoundHttp(origin, newRows, log, cold), expectedGuarded, "dev throwing-layout HTTP");
      assert.deepEqual(await layoutNotFoundBrowser(dir, origin, baseline.http, "dev"), expectedBrowser, "dev client navigation");
      const navigation = await layoutNotFoundBrowser(dir, origin, Object.fromEntries(navigationRows.map((path) => [path, expectedGuarded[path]])), "dev");
      assert.deepEqual(navigation, expectedNavigation, "dev throwing-layout client navigation");
    }));
    for (const name of readdirSync(dir)) if (name !== ".output") rmSync(join(dir, name), { recursive: true, force: true });
    await withBuiltServer(dir, { framework: "start", onServerLog }, (origin: string) => step("isolated .output", async () => {
      assert.deepEqual(await layoutNotFoundHttp(origin, rows), expectedHttp, "isolated HTTP");
      assert.deepEqual(await layoutNotFoundHttp(origin, newRows, log), expectedGuarded, "isolated throwing-layout HTTP");
    }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("public assets use the Next proxy before static serving, including standalone output", options, async () => {
  const root = mkdtempSync(join(tmpdir(), "next-to-start-static-proxy-"));
  const checkDisk = () => {
    if (process.platform !== "darwin") return;
    const disk = spawnSync("df", ["-g", root], { encoding: "utf8" });
    assert.equal(disk.status, 0, disk.stderr);
    assert.ok(Number(disk.stdout.trim().split("\n").at(-1)!.trim().split(/\s+/)[3]) >= 22, "need 22 GiB free before install/build");
  };
  const conditional = (etag: string) => ({ headers: { "if-none-match": etag, "cache-control": "max-age=0" } });
  const range = { headers: { range: "bytes=0-2" } };
  try {
    for (const mount of ["", "/mount"]) {
      const dir = join(root, mount ? "mounted" : "root");
      const login = `${mount}/login`;
      const matcher = [
        "/admin/:path*", "/vault/:path*", "/with-header/:path*", "/alias.txt",
        "/robots.txt", "/favicon.ico", "/sitemap.xml", "/collision",
        // A proxy that decides in its own code, from nextUrl.pathname: any first segment matches.
        "/:first/secret.txt",
        ...(mount ? ["/_next/static/:path*"] : []),
      ];
      const files = {
        ".gitignore": "!/package.json\n!/package-lock.json\n/.next/\n/node_modules/\n",
        "package.json": manifest("static-proxy"),
        "next.config.mjs": `export default { basePath: ${JSON.stringify(mount)} };`,
        "app/layout.tsx": documentLayout,
        "app/page.tsx": text("Ready"),
        "app/login/page.tsx": text("Login"),
        ...(mount ? { "app/collision/page.tsx": text("CollisionPage") } : {}),
        "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export const config = { matcher: ${JSON.stringify(matcher)} };
export function proxy(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  if (pathname === "/alias.txt") {
    const result = NextResponse.rewrite(new URL(${JSON.stringify(`${mount}/${mount ? "with-header/file.txt" : "plain.txt"}`)}, req.url));
    result.headers.set("x-proxy", "rewrite");
    result.headers.set("x-proxy-source", "alias");
    return result;
  }
  // Only the one spelling it knows is protected; any other .../secret.txt passes.
  if (pathname === "/gate/secret.txt") return NextResponse.redirect(new URL(${JSON.stringify(login)}, req.url));
  if (pathname.endsWith("/secret.txt")) return NextResponse.next();
  if (pathname === "/with-header" || pathname.startsWith("/with-header/") || pathname === "/collision") {
    const result = NextResponse.next();
    result.headers.set("x-proxy", "continue");
    return result;
  }
  return NextResponse.redirect(new URL(${JSON.stringify(login)}, req.url));
}
`,
        ...Object.fromEntries(["admin/index.html", "admin/report.txt", "vault/x.txt", "plain.txt", "with-header/file.txt", "gate/secret.txt", "open/secret.txt",
          "robots.txt", "favicon.ico", "sitemap.xml", ...(mount ? ["collision"] : [])]
          .map(name => [`public/${name}`, `fixture data:${name}\n`])),
        ...Object.fromEntries(Object.entries(publicDotFiles).map(([name, content]) => [`public/${name}`, content])),
      };
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), content);
      }
      run(dir, "git", ["init", "-q", "--template="]);
      checkDisk();
      run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
      checkDisk();
      run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);

      // Next 16.2.0's status, body and policy headers, checked against the actual
      // Next build before migrating the same fixture.
      const nextDot = new Map<string, number>();
      async function check(origin: string, framework: string) {
        const get = (path: string, init?: unknown): Promise<Response> => request(origin, `${mount}${path}`, init);
        // Hidden public files are refused as Next.js refuses them; a dot directory such as .well-known still
        // serves a file whose own name isn't hidden (Next.js calls send without a dotfiles option).
        for (const path of publicDotPaths) for (const method of ["GET", "HEAD"] as const) {
          const hidden: Response = await get(path, { method });
          const key = `${mount} ${method} ${path}`;
          if (path === publicDotServed) {
            assert.equal(hidden.status, 200, `${framework} ${key}: a dot directory's file is served`);
            assert.equal(hidden.body, method === "HEAD" ? "" : "DOT-WELLKNOWN-BYTES\n", `${framework} ${key}: the file's bytes`);
          } else assert.doesNotMatch(hidden.body, publicDotBytes, `${framework} ${key}: the file's bytes must never be sent`);
          if (method === "HEAD") assert.equal(hidden.body, "", `${framework} ${key}: HEAD has no body`);
          if (framework === "next") nextDot.set(key, hidden.status);
          // `next dev` answers a hidden public file 400 where `next start` answers 500 (measured on 16.4.6); vite dev answers as next dev does.
          else assert.equal(hidden.status, framework === "dev" && path !== publicDotServed ? 400 : nextDot.get(key), `${framework} ${key}: Next.js's status`);
        }
        const asRedirect = (r: Response, head = false) =>
          assert.deepEqual([r.status, r.headers.location, r.body], [307, login, head ? "" : login]);
        for (const path of ["/admin", "/admin/index.html", "/admin/report.txt", "/vault/x.txt", "/robots.txt", "/favicon.ico", "/sitemap.xml"])
          asRedirect(await get(path));
        const adminSlash = await get("/admin/");
        assert.deepEqual([adminSlash.status, adminSlash.headers.location], [308, `${mount}/admin`]);
        const adminSlashQuery = await get("/admin/?q=blue&sort=asc");
        assert.deepEqual([adminSlashQuery.status, adminSlashQuery.headers.location, adminSlashQuery.body],
          [308, `${mount}/admin?q=blue&sort=asc`, `${mount}/admin?q=blue&sort=asc`]);
        asRedirect(await request(origin, adminSlashQuery.headers.location!));
        // Finding A of the seam review: a covered file asked for by another spelling than its own. proxy.ts
        // runs on that spelling and its own check (pathname === "/gate/secret.txt") lets it through; Next.js
        // then serves the file. The migrated app never serves a covered file by another spelling.
        asRedirect(await get("/gate/secret.txt"));
        // [spelling, Next.js 16.2's answer (measured on the Next build above), the migrated app's in every
        // mode, and the answer at the canonical path it redirects to]. A non-canonical spelling of a covered
        // file is sent (308) to its own spelling, where proxy.ts runs on the path its code expects: the
        // protected one goes on to login, the one proxy.ts allows is served; no spelling returns the bytes.
        const answerOf = (r: Response) => /fixture data:\w+\/secret\.txt|fixture data:admin\/report\.txt/.test(r.body) ? `${r.status} file`
          : `${r.status}${r.headers.location ? ` ${r.headers.location}` : ""}`;
        const spellings: [string, string, string, string | null][] = [
          ["/%67ate/secret.txt", "200 file", `308 ${mount}/gate/secret.txt`, `307 ${login}`],
          ["/g%61te/secret.txt", "200 file", `308 ${mount}/gate/secret.txt`, `307 ${login}`],
          ["//gate/secret.txt", `308 ${mount}/gate/secret.txt`, `308 ${mount}/gate/secret.txt`, `307 ${login}`],
          ["/gate//secret.txt", `308 ${mount}/gate/secret.txt`, `308 ${mount}/gate/secret.txt`, `307 ${login}`],
          ["/GATE/secret.txt", "404", "404", null],
          ["/%6Fpen/secret.txt", "200 file", `308 ${mount}/open/secret.txt`, "200 file"],
          ["/open//secret.txt", `308 ${mount}/open/secret.txt`, `308 ${mount}/open/secret.txt`, "200 file"],
          ["//admin/report.txt", `308 ${mount}/admin/report.txt`, `308 ${mount}/admin/report.txt`, `307 ${login}`],
          ["/admin//report.txt", `308 ${mount}/admin/report.txt`, `308 ${mount}/admin/report.txt`, `307 ${login}`],
        ];
        for (const [path, next, ours, then] of spellings) {
          const spelled: Response = await rawRequest(origin, `${mount}${path}`);
          assert.equal(answerOf(spelled), framework === "next" ? next : ours, `${framework} ${mount}${path}`);
          if (framework !== "next" && then) {
            const followed: Response = await rawRequest(origin, spelled.headers.location!);
            assert.equal(answerOf(followed), then, `${framework} ${mount}${path} -> ${spelled.headers.location}`);
          }
        }
        asRedirect(await get("/admin/report.txt", { method: "HEAD" }), true);
        asRedirect(await get("/admin/report.txt", range));
        asRedirect(await get("/admin/report.txt", conditional("*")));
        const plain = await get("/plain.txt");
        assert.deepEqual([plain.status, plain.headers["x-proxy"], plain.body], [200, undefined, "fixture data:plain.txt\n"]);
        const rewritten = await get("/alias.txt");
        const pass = await get("/with-header/file.txt");
        assert.deepEqual([pass.status, pass.headers["x-proxy"], pass.body], [200, "continue", "fixture data:with-header/file.txt\n"]);
        assert.deepEqual([rewritten.status, rewritten.headers["x-proxy-source"], rewritten.headers["x-proxy"], rewritten.body],
          [200, "alias", mount ? "continue" : "rewrite", mount ? pass.body : plain.body]);
        const passHead = await get("/with-header/file.txt", { method: "HEAD" });
        assert.deepEqual([passHead.status, passHead.headers["x-proxy"], passHead.body], [200, "continue", ""]);
        const passRange = await get("/with-header/file.txt", range);
        assert.deepEqual([passRange.status, passRange.headers["x-proxy"], passRange.headers["content-range"], passRange.body],
          [206, "continue", "bytes 0-2/34", "fix"]);
        assert.ok(pass.headers.etag);
        const passConditional = await get("/with-header/file.txt", conditional(pass.headers.etag));
        assert.deepEqual([passConditional.status, passConditional.headers["x-proxy"], passConditional.body], [304, "continue", ""]);
        if (mount) {
          const samePath = await get("/collision");
          assert.deepEqual([samePath.status, samePath.headers["x-proxy"], samePath.body], [200, "continue", "fixture data:collision\n"]);
          if (framework !== "dev") assert.equal((await request(origin, "/plain.txt")).status, 404);
        }
        if (framework !== "dev") {
          const page: Response = await request(origin, mount || "/");
          const asset = page.body.match(/["']([^"']*\/_next\/static\/[^"']+\.js)["']/)?.[1];
          assert.ok(asset?.startsWith(`${mount}/_next/static/`), `${framework} did not emit a build asset in the matcher namespace`);
          const result: Response = await request(origin, asset);
          if (mount) asRedirect(result);
          else assert.equal(result.status, 200);
        }
      }

      const ready = mount || "/";
      await withBuiltServer(dir, { framework: "next", ready, exactNextNetwork: true }, (origin: string) => check(origin, "next"));
      checkDisk();
      migrateFixture(dir);
      checkDisk();
      run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
      await withBuiltServer(dir, { framework: "start", ready }, (origin: string) => check(origin, "start"));
      // Finding B of the seam review (a covered file once answered 200 under load): the public-file guard
      // is the first Nitro plugin, so it is installed before the server takes its fetch handler, and a
      // The server never answers a covered file while it starts. This probe is bounded.
      const entry = readFileSync(join(dir, ".output/server/index.mjs"), "utf8");
      const pluginList = entry.match(/var plugins = \[([^\]]*)\]/)?.[1] ?? "";
      assert.match(pluginList.trim().split(/,\s*\n/)[0] ?? "", /static_proxy/, `the public-file guard is the first Nitro plugin: ${pluginList}`);
      const coveredPaths = ["/admin", "/admin/index.html", "/admin/report.txt", "/vault/x.txt", "/gate/secret.txt", "/%67ate/secret.txt"].map(path => mount + path);
      const race = await bootRace(dir, { boots: 10, paths: coveredPaths, leak: /fixture data:(admin|vault|gate)/ });
      assert.deepEqual([race.boots, race.leaks], [10, []], JSON.stringify(race.leaks));
      assert.ok(race.answered > 0);
      // If the guard ever ran after an async Nitro plugin, its override couldn't take effect: the server
      // exits non-zero (it used to stay up answering 500 to everything, passing a port-only health check).
      if (!mount) {
        const late = join(root, "late-guard");
        cpSync(join(dir, ".output"), join(late, ".output"), { recursive: true });
        const lateEntry = join(late, ".output/server/index.mjs");
        writeFileSync(lateEntry, readFileSync(lateEntry, "utf8").replace("var plugins = [", "var plugins = [\n\tasync () => { await new Promise((done) => setTimeout(done, 50)); },"));
        const lateRun = spawnSync(process.execPath, [lateEntry], { cwd: late, encoding: "utf8", timeout: 30_000, env: { ...process.env, PORT: "0", HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" } });
        assert.equal(lateRun.status, 1, `${lateRun.status} ${lateRun.signal} ${lateRun.stderr.slice(-400)}`);
        assert.match(lateRun.stderr, /ran after an async Nitro plugin/);
        rmSync(late, { recursive: true, force: true });
      }
      let previewLog = "";
      await assert.rejects(withBuiltServer(dir, { framework: "preview", ready, onServerLog: (chunk: string) => { previewLog += chunk; } }, () => {}));
      assert.match(previewLog, /vite preview is disabled for apps with a Next proxy\. Run npm start/);
      // Exercise a public directory outside the Vite root as well as the normal
      // layout. Change only the dev fixture; the built output is already frozen.
      const realPublic = mount ? join(root, "public-store") : join(dir, "public");
      if (mount) {
        renameSync(join(dir, "public"), realPublic);
        symlinkSync(realPublic, join(dir, "public"), "dir");
      }
      symlinkSync(join(realPublic, "admin/report.txt"), join(dir, "linked.txt"), "file");
      writeFileSync(join(dir, "dev-source.ts"), 'export const devSource = "unrelated module";\n');
      run(dir, process.execPath, ["--input-type=module", "-e", `
        import assert from "node:assert/strict";
        import { realpathSync } from "node:fs";
        import { normalizePath, resolveConfig } from "vite";
        const config = await resolveConfig({}, "serve");
        for (const publicDir of [config.publicDir, realpathSync.native(config.publicDir)]) {
          assert.ok(config.fsDenyGlob(normalizePath(publicDir) + "/admin/report.txt"), publicDir);
        }
        assert.ok(config.fsDenyGlob(config.root + "/.env"));
        assert.ok(!config.fsDenyGlob(config.root + "/dev-source.ts"));
      `]);
      await withBuiltServer(dir, { framework: "dev", ready }, async (origin: string) => {
        await check(origin, "dev");
        const projectFile = "/public/admin/report.txt";
        const fsFile = `/@fs${encodeURI(dir)}${projectFile}`;
        const aliasRows = [
          ...[projectFile, fsFile].flatMap(path => ["", "?raw", "?url", "?inline", "?worker", "?import"].map(query => path + query)),
          "/Public/admin/report.txt", "/linked.txt?raw",
          `/@fs/${encodeURI(dir)}${projectFile}`,
          `/%40fs${encodeURI(dir)}${projectFile}`,
          `/@fs${encodeURI(dir)}/public/admin/../admin/report.txt`,
          `/@fs${encodeURI(dir)}/linked.txt`,
          `/@fs${encodeURI(dir)}/public/admin/index.html`,
          `/@fs${encodeURI(realPublic)}/admin/report.txt`,
        ];
        for (const prefix of new Set(["", mount])) for (const path of aliasRows) {
          const response: Response = await rawRequest(origin, prefix + path);
          assert.deepEqual([response.status, response.body], [404, ""], prefix + path);
        }
        const source: Response = await request(origin, `${mount}/dev-source.ts`);
        assert.equal(source.status, 200);
        assert.match(source.body, /unrelated module/);
        // A request without editor arguments must not launch a process. The
        // HTTP HMR client endpoint serves only the client script, not app files.
        for (const path of ["/__open-in-editor", "/@vite/client"]) {
          const endpoint: Response = await request(origin, `${mount}${path}`);
          assert.doesNotMatch(endpoint.body, /fixture data:(admin\/report\.txt|admin\/index\.html)/);
        }
        writeFileSync(join(dir, "public/with-header/added.txt"), "added while Vite was running");
        const added: Response = await request(origin, `${mount}/with-header/added.txt`);
        assert.deepEqual([added.status, added.headers["x-proxy"], added.body], [200, "continue", "added while Vite was running"]);
        writeFileSync(join(dir, "public/with-header/index.html"), "dev directory index");
        const index: Response = await request(origin, `${mount}/with-header`);
        assert.deepEqual([index.status, index.headers["x-proxy"], index.body], [200, "continue", "dev directory index"]);
      });
      for (const name of readdirSync(dir)) if (name !== ".output") rmSync(join(dir, name), { recursive: true, force: true });
      await withBuiltServer(dir, { framework: "start", ready }, (origin: string) => check(origin, "standalone"));
      const relocated = join(dir, "relocated");
      mkdirSync(relocated);
      renameSync(join(dir, ".output"), join(relocated, ".output"));
      await withBuiltServer(relocated, { framework: "start", ready, cwd: root }, (origin: string) => check(origin, "relocated"));
      rmSync(dir, { recursive: true, force: true });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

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
  // Imports next/server, so the migration rewrites it and the app's formatter then reformats it (quotes,
  // wrapping): the read the migration planned must still be found (by syntax, not text).
  "src/app/api/runtime-module/route.ts": `import { readFileSync } from "node:fs";
import { NextResponse } from "next/server";
export function GET() { return new NextResponse(readFileSync(new URL("./data.txt", import.meta.url), "utf8")); }`,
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
  "docs/(group)/[language]/index.mdx": "literal route segments",
  "docs/(group)/[language]/.env": "must not ship",
  "docs/(group)/l/mismatch.mdx": "must not substitute",
  "src/app/api/runtime-brackets/route.ts": `import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
const dir = path.resolve("docs/(group)/[language]");
export function GET() {
  return Response.json({ entries: readdirSync(dir).filter(name => !name.startsWith(".")),
    content: readFileSync("docs/(group)/[language]/index.mdx", "utf8") });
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
  // The require() kept lazy went through createRequire, which Nitro doesn't trace, so a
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
    // fixture-gate is bundled into the server code; what it requires is external.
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
  // The synthetic Next 16.2 comparison checks actions only run from pages
  // that include them and pass proxy.ts. A layout guard does not hide the
  // guarded page's own payload, so that is the one allowed marker.
  // Controls include forged hints, new routes and actions after migration,
  // overlapping route patterns, annotated exports, imports in comments,
  // layout-only URLs, mismatched params and off-site hints.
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
        // A GET is retried once on a connection failure before any response (fetchRetryingConnection); a POST never.
        // A failure names the call, so a connection error says which request it was.
        const response = await (post ? fetch : fetchRetryingConnection)(url, {
          method: post ? "POST" : "GET",
          redirect: "manual",
          // A same-origin browser's fetch metadata, which Start's CSRF check (src/start/next-page-request.ts) requires:
          // these calls are an unauthenticated client on the app's own origin, not a cross-site page.
          headers: { "x-tsr-serverFn": "true", accept: "application/x-ndjson, application/json", "sec-fetch-site": "same-origin", ...(post ? { "content-type": "application/json" } : {}), ...(hint === undefined ? {} : { "x-next-to-start-page": hint }), ...headers },
          body: post ? payload : undefined,
        }).catch((error: Error) => {
          throw new Error(`${post ? "POST" : "GET"} ${fn} (hint ${hint ?? "none"}): ${error.message}`, { cause: error });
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
      // The action facade's shape: the action is its $fn, exported by renaming (and as default); /public's
      // button imports the default, so facadeAction runs there and nowhere else; facadeOther, imported by
      // no page, nowhere.
      assert.deepEqual((await call("app/facade-actions.ts#facadeAction$fn", { hint: "/public", data: ["public"] })).ran, ["facade public"], "facade action from /public");
      for (const hint of ["/admin", "/self", "/signup", undefined])
        assert.deepEqual((await call("app/facade-actions.ts#facadeAction$fn", { hint, data: ["x"] })).ran, [], `facade action, hint ${hint}`);
      assert.deepEqual((await call("app/facade-actions.ts#facadeOther$fn", { hint: "/public", data: [] })).ran, [], "facade action no page imports");
      // An action that calls another server-side (chainOther's implementation calls chainFeat): the nested
      // call is the app's own server code, not page-checked again, as under Next.js. /public imports only
      // chainOther; chainFeat is part of /public through chainOther's implementation, so the browser may
      // call it from there, and from no page that doesn't reach it.
      assert.deepEqual((await call("app/chain-other.ts#chainOther$fn", { hint: "/public", data: [] })).ran, ["chain other", "chain feat"], "chained, production");
      assert.deepEqual((await call("app/chain-feat.ts#chainFeat$fn", { hint: "/public", data: [] })).ran, ["chain feat"], "the nested action directly, from the page that reaches it");
      for (const hint of ["/self", "/signup"]) {
        assert.deepEqual((await call("app/chain-other.ts#chainOther$fn", { hint, data: [] })).ran, [], `chained, from ${hint}`);
        assert.deepEqual((await call("app/chain-feat.ts#chainFeat$fn", { hint, data: [] })).ran, [], `nested action directly, from ${hint}`);
      }
      // A Server Component's <form action> (/admin) and a root layout provider's action (every page): the
      // Browser Flight dispatch carries the page too; this checks only the direct response.
      for (const hint of [undefined, "/admin", "/public", "/self"])
        assert.deepEqual((await call("app/admin-actions.ts#adminFormAction$fn", { hint, data: [] })).ran, [], `admin form action, hint ${hint}`);
      assert.deepEqual((await call("app/root-actions.ts#rootAction$fn", { hint: "/public", data: [] })).ran, ["root"], "the root layout's action from a public page, as on Next.js");
      for (const hint of [undefined, "/admin", "//evil.example/public"])
        assert.deepEqual((await call("app/root-actions.ts#rootAction$fn", { hint, data: [] })).ran, [], `root action, hint ${hint}`);
      // An action whose export has a type annotation (written after the migration, used only on /admin).
      for (const hint of [undefined, "/admin", "/public", "/self"])
        assert.deepEqual((await call("app/typed-actions.ts#typedAction$fn", { hint, data: [] })).ran, [], `typed action, hint ${hint}`);
      // A layout whose data is protected only through its pages: proxy.ts covers /vault/..., and no /vault page exists.
      // Next.js answers /vault with its root not-found and never runs the layout; so does the migrated app (the
      // no-page index throws the root's notFound).
      const direct = await request(origin, "/vault");
      assert.equal(direct.status, 404);
      assert.doesNotMatch(direct.body, /SECRET-VAULT/);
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
      // a router matching /ADMIN would have unlocked /admin's data and actions).
      for (const hint of ["/ADMIN", "/%61dmin", "/admin/", "/./admin", "/Admin?x=1"]) {
        assert.deepEqual((await call("src/routes/admin/index.tsx#loadPage", { hint, data: { params: {} } })).markers, [], `admin data, hint ${hint}`);
        assert.deepEqual((await call(shared, { hint, data: ["x"] })).ran, [], `shared action, hint ${hint}`);
      }
      // A route file written after the migration with createFileRoute under another name (review of
      // the map missed its route id and its data function ran as an ordinary one).
      for (const hint of [undefined, "/admin/extra", "/public", "/ADMIN/extra"])
        assert.deepEqual((await call("src/routes/admin/extra/index.tsx#loadExtra", { hint, data: { params: {} } })).markers, [], `aliased route, hint ${hint}`);
      // A server function in a file the router ignores (src/routes/admin/extra/-data.ts): the build doesn't
      // stop on it, and it runs only for a page whose routes import it, under that page's rules.
      const helper = "src/routes/admin/extra/-data.ts#loadHelper";
      for (const hint of [undefined, "/admin/extra", "/public", "/ADMIN/extra"])
        assert.deepEqual((await call(helper, { hint, data: undefined })).markers, [], `helper, hint ${hint}`);
      assert.deepEqual((await call(helper, { hint: "/admin/extra", data: undefined, headers: { cookie: "session=ok" } })).markers, ["SECRET-HELPER"], "signed in, from the page that imports it");
      assert.deepEqual((await call(helper, { hint: "/public", data: undefined, headers: { cookie: "session=ok" } })).markers, [], "signed in, from a page that doesn't");
      // The fixture: its prettier writes no semicolons, so the build's map never reached the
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
      // Signed in, the Server Component form action reads its field: the browser's call is a multipart FormData
      // with the action's argument list in one reserved field (src/start/actions.ts), as the serverAction stand-in
      // sends it; the action gets a real FormData.
      await t.test("a signed-in form action gets its FormData", async () => {
        const id = ids.get("app/admin-actions.ts#adminFormAction$fn");
        assert.ok(id);
        const form = new FormData();
        form.set("note", "hi");
        form.set("$next-to-start:action-args", JSON.stringify({ at: 0, args: [null] }));
        const before = effects().length;
        const response = await fetch(`${origin}/_serverFn/${id}`, {
          method: "POST",
          redirect: "manual",
          headers: { "x-tsr-serverFn": "true", accept: "application/x-ndjson, application/json", "sec-fetch-site": "same-origin", "x-next-to-start-page": "/admin", cookie: "session=ok" },
          body: form,
        });
        await response.text();
        assert.deepEqual(effects().slice(before), ["admin form hi"]);
      });
    });
    const entry = join(dir, ".output/server/index.mjs");
    const builtServer = readFileSync(entry, "utf8");
    // The build's map is in the server, stamped by this build (the build checks that itself, reading the
    // bundle back), and the hand-over sets it.
    const protocolInMap = /(["']?protocol["']?\s*:\s*["'])next-to-start\/server-function-pages@2(["'])/;
    assert.match(builtServer, protocolInMap, "the map, with its protocol, is in the server");
    assert.match(builtServer, /["']?stamp["']?\s*:\s*["']next-to-start\/server-function-pages@2#[0-9a-f-]{36}["']/, "and this build's stamp");
    const handOver = "globalThis.__nextToStartServerFunctionPages = PAGES;";
    assert.ok(builtServer.includes(handOver), "the map's hand-over is in the server");
    // A map from another version of the plugin (a stand-in taken piecemeal from another migration): the
    // server doesn't start, and says why.
    writeFileSync(entry, builtServer.replace(protocolInMap, "$1next-to-start/server-function-pages@1$2"));
    const skewLog: string[] = [];
    await assert.rejects(withBuiltServer(dir, { framework: "start", onServerLog: (text: string) => skewLog.push(text) }, async () => "started"));
    assert.match(skewLog.join(""), /its map comes from another version of src\/start\/server-function-pages\.ts .*the server doesn't start/);
    // The same build with the hand-over not setting the map (as with a runtime file without that guard):
    // route functions and actions are refused, not run as ordinary server functions.
    writeFileSync(entry, builtServer.replace(handOver, "void 0;"));
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      const call = caller(origin, ids);
      for (const hint of [undefined, "/admin", "/public"])
        assert.deepEqual((await call("src/routes/admin/index.tsx#loadPage", { hint, data: { params: {} } })).markers, [], `no map: admin data, hint ${hint}`);
      assert.deepEqual((await call("src/routes/admin/extra/index.tsx#loadExtra", { hint: "/admin/extra", data: { params: {} } })).markers, []);
      assert.deepEqual((await call("app/shared-actions.ts#sharedAction$fn", { hint: "/public", data: ["x"] })).ran, [], "no map: no action runs");
    });
    // A fresh vite dev session, after one visit to /public and before any action has run (so nothing has
    // loaded chainOther's implementation yet): the first call of chainOther runs, chainFeat with it, and
    // chainFeat called directly from /public runs on its first call too. (Before, the dev map learned
    // chainOther's implementation only once a call had loaded it, so the nested call was refused.)
    await withBuiltServer(dir, { framework: "dev", ready: "/public" }, async (origin: string) => {
      const devIds = new Map<string, string>();
      for (const [file, names] of [["app/chain-other.ts", ["chainOther$fn"]], ["app/chain-feat.ts", ["chainFeat$fn"]]] as const) {
        const client = await (await fetch(`${origin}/${file}`)).text();
        const found = [...client.matchAll(/createClientRpc\(\s*"([^"]+)"/g)].map((m) => m[1]!);
        names.forEach((name, i) => found[i] && devIds.set(`${file}#${name}`, found[i]!));
      }
      assert.equal(devIds.size, 2, "the dev client modules name both actions");
      const call = caller(origin, devIds);
      assert.deepEqual((await call("app/chain-feat.ts#chainFeat$fn", { hint: "/public", data: [] })).ran, ["chain feat"], "dev, cold: the nested action directly, first call");
      assert.deepEqual((await call("app/chain-other.ts#chainOther$fn", { hint: "/public", data: [] })).ran, ["chain other", "chain feat"], "dev, cold: chained, first call");
      assert.deepEqual((await call("app/chain-feat.ts#chainFeat$fn", { hint: "/self", data: [] })).ran, [], "dev: not from a page that doesn't reach it");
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
      const brackets = await get("/api/runtime-brackets");
      assert.equal(brackets.status, 200, brackets.body);
      assert.deepEqual(JSON.parse(brackets.body), { entries: ["index.mdx"], content: "literal route segments" });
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
  }, async dir => {
    writeFileSync(join(dir, "content/examples/en.mdx"), "cwd content shipped");
    rmSync(join(dir, "content/examples/delete-me.mdx"));
    writeFileSync(join(dir, "data-tree/two.txt"), "two");
    rmSync(join(dir, "data-tree/remove.txt"));
    appendFileSync(join(dir, ".gitignore"), "data-tree/newly-ignored.json\n");
    symlinkSync(join(dir, "traced/keep.txt"), join(dir, "data-tree/link.txt"));
    symlinkSync(process.execPath, join(dir, "traced/outbound.txt"));
    const config = join(dir, "vite.config.ts");
    await setRuntimeFiles(config, { include: ["config/**", ...credentials.map(path => "./config/" + path)] });
  });
});

test("the build preserves large authored and inferred trace assets and resolves a declaration-mapped runtime import", options, async () => {
  await builtApp({
    "package.json": manifest("next-authored-runtime-traces"),
    "next.config.mjs": "export default { outputFileTracingIncludes: { '/': ['./traced/*'] } };",
    "tsconfig.json": JSON.stringify({ compilerOptions: {
      baseUrl: ".", jsx: "react-jsx", module: "esnext", moduleResolution: "bundler",
      paths: { react: ["./node_modules/@types/react"] },
    } }),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": `import React from "react";
export default function Page() { return <p>Runtime React {React.version}</p>; }`,
    "app/api/read/route.ts": `import { readdirSync } from "node:fs";
import { join } from "node:path";
export function GET() { return Response.json(readdirSync(join(process.cwd(), "inferred")).length); }`,
    ...Object.fromEntries(Array.from({length: 387}, (_, i) => [`inferred/f${i}.txt`, String(i)])),
    "traced/seed.txt": "seed",
  }, async (dir, log) => {
    assert.match(log, /source Next trace explicitly selected 5783 files/);
    assert.match(log, /total: 6170 files/);
    const shipped = join(dir, ".output", "runtime-files", "traced");
    assert.equal(readdirSync(shipped).length, 5783);
    assert.equal(readFileSync(join(shipped, "f5781.txt"), "utf8"), "line 5781");
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      const page = await request(origin, "/");
      assert.equal(page.status, 200);
      assert.match(page.body, /Runtime React/);
      assert.equal((await request(origin, "/api/read")).body, "387");
    });
  }, dir => {
    for (let i = 0; i < 5782; i++) writeFileSync(join(dir, "traced", `f${i}.txt`), "line " + i);
    writeFileSync(join(dir, "traced", ".hidden.txt"), "must not ship");
    writeFileSync(join(dir, "traced", "service-account.json"), "must not ship");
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
    const artifact = join(dir, ".output", "runtime-files");
    const update = async (settings: { limit?: number; warn?: boolean; include?: string[] }) => {
      rmSync(join(dir, ".output"), { recursive: true, force: true });
      await setRuntimeFiles(config, settings);
      return viteBuild(dir);
    };
    for (let i = 0; i < 256; i++) writeFileSync(join(dir, `big/${i}.txt`), "extra");
    const overDirectory = "[runtime files] not copied big: 257 files, 1284 bytes; runtimeFiles.maxFilesPerDirectory is 256 (review and raise it in vite.config or add an explicit include); set runtimeFiles.onLimit: \"warn\" in vite.config to build without this group";
    const failed = await update({});
    assert.equal(failed.status, 1);
    assert.ok(failed.log.includes(overDirectory));
    const raised = await update({ limit: 257 });
    assert.equal(raised.status, 0, raised.log);
    assert.ok(existsSync(join(artifact, "big/255.txt")));
    truncateSync(join(dir, "huge/seed.txt"), 50_000_001);
    const byteLimit = await update({ include: ["huge/**"] });
    assert.equal(byteLimit.status, 1);
    assert.match(byteLimit.log, /1 files, 50000001 bytes; hard total limit is 5000 files \/ 50000000 bytes/);
    for (let i = 0; i < 5000; i++) writeFileSync(join(dir, `many/${i}.txt`), "");
    const fileLimit = await update({ include: ["many/**"] });
    assert.equal(fileLimit.status, 1);
    assert.match(fileLimit.log, /5001 files, 4 bytes; hard total limit is 5000 files \/ 50000000 bytes/);
    const warn = await update({ warn: true, include: ["huge/**", "many/**"] });
    assert.equal(warn.status, 0, warn.log);
    assert.ok(warn.log.includes(overDirectory));
    assert.match(warn.log, /5002 files, 50000005 bytes; hard total limit is 5000 files \/ 50000000 bytes/);
    for (const path of ["huge", "many", "big"]) assert.ok(!existsSync(join(artifact, path)), path);
  });
});

test("builds as generated, as next build does: a read directory already over 256 files, JSX in an .mjs module, a template-string import() of a workspace package", options, async () => {
  // the fixture: next build passes; the migrated build stopped at the per-directory limit (1296 pages), at
  // the server-function page scan reading lib .mjs as plain JS, and at runtimeReads' import(...) argument.
  const content: Record<string, string> = {};
  for (let i = 0; i < 300; i++) content[`content/p${i}.md`] = `post ${i}`;
  await builtApp({
    "package.json": JSON.stringify({ ...JSON.parse(manifest("builds-as-generated")), workspaces: ["packages/*"], dependencies: { ...JSON.parse(manifest("x")).dependencies, msgs: "*" } }),
    "packages/msgs/package.json": JSON.stringify({ name: "msgs", version: "1.0.0", type: "module", exports: { "./*": ["./src/*", "./src/*.json"] } }),
    "packages/msgs/src/locales/en.json": JSON.stringify({ hi: "hello in en" }),
    "app/layout.tsx": documentLayout,
    "lib.mjs": "export function Hello() {\n  return <b>hello from .mjs</b>;\n}\n",
    "app/page.tsx": `import { Hello } from "../lib.mjs";\nexport default function Home() {\n  return <Hello />;\n}\n`,
    "app/posts/[slug]/page.tsx": `import { readFile } from "node:fs/promises";\nimport { join } from "node:path";\nexport default async function Post({ params }: { params: Promise<{ slug: string }> }) {\n  const { slug } = await params;\n  const text = await readFile(join(process.cwd(), "content", \`\${slug}.md\`), "utf8");\n  return <pre>{text}</pre>;\n}\n`,
    "app/msgs/[lang]/page.tsx": `export default async function Page({ params }: { params: Promise<{ lang: string }> }) {\n  const { lang } = await params;\n  const { default: messages } = await import(\`msgs/locales/\${lang}.json\`);\n  return <p>{messages.hi}</p>;\n}\n`,
    ...content,
  }, async dir => {
    const config = readFileSync(join(dir, "vite.config.ts"), "utf8");
    assert.match(config, /\/\/ content\/ held 300 matching files at migration[^]*?const runtimeFiles = \{\s*maxFilesPerDirectory: 768,/);
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      const home: Response = await request(origin, "/");
      assert.equal(home.status, 200, home.body.slice(0, 300));
      assert.match(home.body, /<b>hello from \.mjs<\/b>/);
      const post: Response = await request(origin, "/posts/p299");
      assert.equal(post.status, 200, post.body.slice(0, 300));
      assert.match(post.body, /<pre>post 299<\/pre>/);
      const msgs: Response = await request(origin, "/msgs/en");
      assert.equal(msgs.status, 200, msgs.body.slice(0, 300));
      assert.match(msgs.body, /<p>hello in en<\/p>/);
    });
  });
});

// A catch-all's parent URL Next.js serves with another page (/en/blog is (protected)/[...path] with
// path ["blog"]) must keep that page's layouts. Next 16.2.0 on this fixture: /en/blog 307 to /en/login (the guard
// runs), /en/blog/x the blog page, /en/other 307. When the layouts differ the URL isn't migrated: 404 and flagged,
// never the page without its guard. The mirror (blog/layout.tsx wraps the URL, not the page) also stays a 404.
test("a catch-all's parent URL whose page has other layouts than the URL stays a 404, and the guarded page never renders without its guard", options, async () => {
  const shared = {
    "package.json": manifest("catch-all-guard"),
    "app/layout.tsx": documentLayout,
    "app/[locale]/login/page.tsx": `export default function Login() {\n  return <p>LOGIN</p>;\n}\n`,
    "app/[locale]/blog/[...path]/page.tsx": `export default async function Blog({ params }: { params: Promise<{ path: string[] }> }) {\n  return <p>BLOG {(await params).path.join("/")}</p>;\n}\n`,
  };
  const guarded = {
    ...shared,
    "app/[locale]/(protected)/layout.tsx": `import { cookies } from "next/headers";\nimport { redirect } from "next/navigation";\nexport default async function Protected({ children }: { children: React.ReactNode }) {\n  if (!(await cookies()).get("session")) redirect("/en/login");\n  return <>{children}</>;\n}\n`,
    "app/[locale]/(protected)/[...path]/page.tsx": `export default async function Secret({ params }: { params: Promise<{ path: string[] }> }) {\n  return <p>SECRET {(await params).path.join("/")}</p>;\n}\n`,
  };
  const mirror = {
    ...shared,
    "app/[locale]/[...path]/page.tsx": `export default async function Outer({ params }: { params: Promise<{ path: string[] }> }) {\n  return <p>OUTER {(await params).path.join("/")}</p>;\n}\n`,
    "app/[locale]/blog/layout.tsx": `export default function BlogLayout({ children }: { children: React.ReactNode }) {\n  return <section>BLOG-LAYOUT{children}</section>;\n}\n`,
  };
  const probe = async (origin: string, where: string, mirrored: boolean) => {
    const blog: Response = await request(origin, "/en/blog");
    assert.equal(blog.status, 404, `${where}: /en/blog`);
    assert.doesNotMatch(blog.body, /SECRET|OUTER|BLOG-LAYOUT/, `${where}: /en/blog renders nothing of either page`);
    const deeper: Response = await request(origin, "/en/blog/x");
    assert.equal(deeper.status, 200, `${where}: /en/blog/x`);
    assert.match(deeper.body, /BLOG (?:<!-- -->)?x/);
    const other: Response = await request(origin, "/en/other");
    if (mirrored) assert.deepEqual([other.status, /OUTER (?:<!-- -->)?other/.test(other.body)], [200, true], `${where}: /en/other`);
    else assert.deepEqual([other.status, other.headers.location, /SECRET/.test(other.body)], [307, "/en/login", false], `${where}: /en/other`);
  };
  for (const [files, mirrored] of [[guarded, false], [mirror, true]] as const) {
    await builtApp(files, async (dir) => {
      const copy = mkdtempSync(join(tmpdir(), "catch-all-guard-output-"));
      try {
        cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
        await withBuiltServer(dir, { framework: "start", ready: "/en/login" }, (origin: string) => probe(origin, "built", mirrored));
        await withBuiltServer(copy, { framework: "start", ready: "/en/login" }, (origin: string) => probe(origin, "isolated .output", mirrored));
        await withBuiltServer(dir, { framework: "dev", ready: "/en/login" }, (origin: string) => probe(origin, "vite dev", mirrored));
      } finally {
        rmSync(copy, { recursive: true, force: true });
      }
    });
  }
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

// Bracket notation reads NODE_ENV and our other variables as process.env["X"], which vite dev's define doesn't
// replace. The build's does, so a built server didn't change; this holds it so: whatever NODE_ENV the built
// server starts with, it is the production server, as `next start` is (Next.js 16.2 on the same app, with
// NODE_ENV unset, development and production: phase-production-server, .env.production, exit code 143 on
// SIGTERM; it leaves a NODE_ENV that was set as it was, and so does the migrated server).
test("a built server is the production server whatever NODE_ENV it starts with: phase, .env file, exit on SIGTERM", options, async () => {
  const { spawn } = await import("node:child_process");
  const { connect } = await import("node:net");
  await builtApp(
    {
      "package.json": manifest("node-env"),
      "next.config.mjs": `export default (phase) => {\n  globalThis.__configPhase = phase;\n  return {};\n};\n`,
      ".env.production": "WHICH_ENV_FILE=production\n",
      ".env.development": "WHICH_ENV_FILE=development\n",
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "home"),
      "public/readme.txt": "public\n",
      "proxy.ts": `import { NextResponse } from "next/server";
const envAtLoad = process.env;
const phaseAtLoad = Reflect.get(envAtLoad, "NODE_ENV") ?? "unset";
const fileAtLoad = Reflect.get(envAtLoad, "WHICH_ENV_FILE") ?? "unset";
export function proxy() {
  const response = NextResponse.next();
  response.headers.set("x-mode-at-load", phaseAtLoad);
  response.headers.set("x-file-at-load", fileAtLoad);
  return response;
}
`,
      // Read through an alias, which the build can't inline (a constant key it folds into process.env["NODE_ENV"]
      // and replaces): the answer is the server's environment, not the build's.
      "app/probe/route.ts": `export const dynamic = "force-dynamic";\nexport function GET() {\n  const env: Record<string, string | undefined> = process.env;\n  return Response.json({\n    phase: (globalThis as { __configPhase?: string }).__configPhase ?? null,\n    envFile: env["WHICH_ENV_FILE"] ?? null,\n    nodeEnv: env["NODE_ENV"] ?? null,\n  });\n}\n`,
    },
    async (dir) => {
      for (const nodeEnv of [undefined, "development", "production"]) {
        const port = 43000 + Math.floor(Math.random() * 15000);
        const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" };
        delete env.NODE_ENV;
        if (nodeEnv) env.NODE_ENV = nodeEnv;
        const server = spawn(process.execPath, [join(dir, ".output/server/index.mjs")], { cwd: dir, env, stdio: "ignore" });
        const exited = new Promise<{ code: number | null; signal: string | null }>((done) => server.on("exit", (code, signal) => done({ code, signal })));
        try {
          let up = false;
          for (let i = 0; i < 300 && !up; i++) {
            up = await new Promise<boolean>((done) => {
              const socket = connect(port, "127.0.0.1", () => { socket.destroy(); done(true); });
              socket.on("error", () => done(false));
            });
            if (!up) await new Promise((r) => setTimeout(r, 100));
          }
          const origin = `http://127.0.0.1:${port}`;
          const probe = JSON.parse((await request(origin, "/probe")).body);
          // The built server runs no config code (src/start/next-config-at-build.ts evaluated it at build), so its
          // function isn't called here; next start calls it with phase-production-server (a listed difference).
          assert.deepEqual(probe, { phase: null, envFile: "production", nodeEnv: nodeEnv ?? "production" }, `NODE_ENV ${nodeEnv ?? "unset"}`);
          for (const path of ["/", "/readme.txt"]) {
            const response = await request(origin, path);
            assert.equal(response.status, 200, path);
            assert.equal(response.headers["x-mode-at-load"], nodeEnv ?? "production", path);
            assert.equal(response.headers["x-file-at-load"], "production", path);
          }
          server.kill("SIGTERM");
          const exit = await Promise.race([exited, new Promise<null>((r) => setTimeout(() => r(null), 10_000))]);
          // process.exit(143) from the signal handler: an exit code, not death by the signal.
          assert.deepEqual(exit, { code: 143, signal: null }, `NODE_ENV ${nodeEnv ?? "unset"}: exits on SIGTERM as next start does`);
        } finally {
          server.kill("SIGKILL");
        }
      }
    },
  );
});

test("a register() that rejects: the server keeps running, every request is a 500, the hook's error is logged, and no unhandled rejection", options, async () => {
  const workspace = mkdtempSync(join(tmpdir(), "rejecting-register-"));
  const root = join(workspace, "app");
  const isolated = join(workspace, "isolated");
  try {
    const pkg = JSON.parse(manifest("instrumentation"));
    pkg.dependencies.next = "16.4.6";
    const files = {
      "package.json": JSON.stringify(pkg),
      "instrumentation.ts": `export async function register() {\n  console.error("fixture: register called");\n  await new Promise((resolve) => setTimeout(resolve, 1500));\n  throw new Error("db down");\n}\n`,
      "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() {\n  console.error("fixture: proxy ran");\n  return NextResponse.next();\n}\nexport const config = { matcher: ["/probe.txt", "/"] };\n`,
      "public/probe.txt": "rejecting-register-asset-marker",
      "app/layout.tsx": documentLayout,
      "app/page.tsx": text("Home", "rejecting-register-page-marker"),
      "app/api/ping/route.ts": `export function GET() {\n  return Response.json("pong");\n}\n`,
    };
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    const compare = async (dir: string, framework: "next" | "start" | "dev", label: string) => {
      // Start a new process for each row: the asset must not have been preceded by a page probe or vice versa.
      for (const ready of ["/probe.txt", "/"]) {
        let log = "";
        const context = `${label} first ${ready}`;
        await withBuiltServer(dir, { framework, ready, readyTimeout: 20_000, onServerLog: (text: string) => { log += text; } }, async (
          origin: string, { firstResponse }: { firstResponse: { status: number; body: string; headers: Headers } },
        ) => {
          console.error(`rejecting register ${context}:`, JSON.stringify([firstResponse.status, firstResponse.headers.get("content-type"), firstResponse.body.slice(0, 100)]));
          assert.equal(firstResponse.status, 500, context);
          assert.equal(firstResponse.body, "Internal Server Error", context);
          assert.equal(firstResponse.headers.get("content-type"), null, context);
          assert.equal((await request(origin, "/probe.txt")).status, 500, `${context}: later public file`);
          assert.equal((await request(origin, "/api/ping")).status, 500, `${context}: later handler`);
        });
        assert.match(log, /An error occurred while loading instrumentation hook: db down/, context);
        assert.equal([...log.matchAll(/fixture: register called/g)].length, 1, context);
        assert.doesNotMatch(log, /unhandledRejection|fixture: proxy ran/, context);
      }
    };
    buildNext(root);
    await compare(root, "next", "Next");
    rmSync(join(root, ".next"), { recursive: true, force: true });
    buildMigrated(root);
    await compare(root, "start", "Start");
    cpSync(join(root, ".output"), join(isolated, ".output"), { recursive: true, dereference: true });
    const parked = join(workspace, "parked");
    renameSync(root, parked);
    try {
      await compare(isolated, "start", "isolated");
    } finally {
      renameSync(parked, root);
    }
    await compare(root, "dev", "Vite dev");
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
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
    const entryOption = /,?\s*start:\s*\{\s*entry:\s*["']start\/next-page-request["'],?\s*\}/;
    assert.match(withEntry, entryOption);
    writeFileSync(vite, withEntry.replace(entryOption, ""));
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
    writeFileSync(list, readFileSync(list, "utf8").replace(/checkedOrigins\(\s*\[/, `checkedOrigins([\n  "allowed.example",`));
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
          ["/admin/", "308 /admin", "308 /admin"],
          ["/admin/?q=blue&sort=asc", "308 /admin?q=blue&sort=asc", "308 /admin?q=blue&sort=asc"],
          ["//admin", "308 /admin", "308 /admin"],
          ["/./admin", "307 /login", "307 /login"],
          ["/admin/%2e%2e/admin", "307 /login", "307 /login"],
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
          ["/admin\\settings", "308 /admin/settings", "307 /login"],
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
        const differing: string[] = [];
        for (const [path, next, ours] of rows) {
          const { answer, body } = await get(path);
          const leaked = PROTECTED.filter((marker) => body.includes(marker));
          if (answer !== ours || leaked.length) differing.push(`${path}: got ${answer}${leaked.length ? ` LEAKED ${leaked}` : ""}, expected ${ours} (Next.js answers ${next})`);
        }
        assert.deepEqual(differing, []);
        // An escaped spelling goes to the plain one, where the proxy runs.
        assert.equal((await get("/admin")).answer, "307 /login");
        assert.equal((await get("/admin?q=blue&sort=asc")).answer, "307 /login");
        assert.equal((await request(origin, "/admin", { headers: { cookie: "session=1" } })).status, 200, "with a session the page renders");
      });
    },
  );
});

// December 16: a URL that matched only a layout (app/vault/layout.tsx, no page) answered 404 with the layout's
// content in the HTML and in the page's data: the not-found rendered inside the layout, whose loader had run.
// Next.js renders its root not-found and never runs the layout. Next.js 16.2's answer is beside each row.
// The pipeline's internal request headers (stand-ins/next/internal-headers.ts) can't come from a client. A forged
// x-next-path-prefix made the server's router render /admin/users (and run its data) for GET /users after proxy.ts
// had checked /users; a forged x-next-original-cookie replaced the cookies a pages API route read with ones
// proxy.ts never saw. Next.js 16.2.0 ignores both: each row has its answer.
test("forged internal request headers change nothing a request gets, as on Next.js; the proxy's own prefix rewrite still works", options, async () => {
  const { INTERNAL_HEADERS_FIXTURE, INTERNAL_HEADER_MARKERS, INTERNAL_HEADER_ROWS } = await import("./tools/internal-headers-fixture.mjs" as string);
  await builtApp({ "package.json": manifest("internal-headers"), ...INTERNAL_HEADERS_FIXTURE }, async (dir) => {
    await withBuiltServer(dir, { framework: "start" }, async (origin: string) => {
      for (const [what, path, headers, status, location, markers, json] of INTERNAL_HEADER_ROWS as [string, string, Record<string, string>, number, string | null, string[], unknown][]) {
        const response = await fetch(origin + path, { redirect: "manual", headers });
        const body = (await response.text()).replaceAll("<!-- -->", "");
        assert.deepEqual(
          {
            status: response.status,
            location: response.headers.get("location"),
            markers: (INTERNAL_HEADER_MARKERS as string[]).filter((marker) => body.includes(marker)),
            json: json === null ? null : JSON.parse(body),
          },
          { status, location, markers, json },
          `${what} (${path}): Next.js 16.2.0 answers ${status}${location ? ` ${location}` : ""} ${markers.join(",")}`,
        );
      }
    });
  });
});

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
          ["/vault/", "308 /vault", 308, [], []],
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
        const beforeSlash = ran().length;
        const slash = await request(origin, "/vault/?q=blue&sort=asc");
        assert.deepEqual([slash.status, slash.headers.location, slash.body], [308, "/vault?q=blue&sort=asc", "/vault?q=blue&sort=asc"]);
        assert.equal((await request(origin, slash.headers.location!)).status, 404);
        assert.deepEqual(ran().slice(beforeSlash), []);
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
      const written = readFileSync(join(dir, "src/start/allowed-origins.ts"), "utf8").replace(/\r\n/g, "\n");
      assert.match(written, /checkedOrigins\(\[\s*(?:\/\/[^\n]*\s*)*\]\)/, "the list as the migration writes it: empty (whatever the app's formatter made of it)");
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
          ["/base/./admin/", "307 /base/login/", "307 /base/login/"],
        ];
        const differing: string[] = [];
        for (const [path, next, ours] of rows) {
          const { answer, body } = await get(path);
          const leaked = PROTECTED.filter((marker) => body.includes(marker));
          if (answer !== ours || leaked.length) differing.push(`${path}: got ${answer}${leaked.length ? ` LEAKED ${leaked}` : ""}, expected ${ours} (Next.js answers ${next})`);
        }
        assert.deepEqual(differing, []);
        // Where a 308 goes, the proxy answers: the one spelling reaches it.
        for (const target of ["/base/%C3%BCber/", "/base/admin/"]) assert.equal((await get(target)).answer, "307 /base/login/", target);
        // Signed in, the pages render.
        for (const [path, marker] of [["/base/admin/", "ADMIN-MARKER"], ["/base/%C3%BCber/", "UBER-MARKER"]] as const)
          assert.match((await get(path, "session=1")).body, new RegExp(marker), path);
      });
    },
  );
});

// One redirect, never two: the pipeline's canonical step (requestPath, then the public file index's
// canonicalPathOf, then the basePath and trailingSlash policy) answers every wrong spelling with a single 308, for a
// covered public file, an uncovered one and a page, with and without basePath and trailingSlash. Followed hop by hop
// with a session (so proxy.ts lets everything through): at most one 308, and exactly one where the spelling isn't the
// path's own; the end is the right content. A proxy.ts rewrite to another spelling of a covered file is the one way
// to reach the static guard's own redirect without the canonical step: logged as an observation.
test("every wrong spelling of a public file or a page takes exactly one redirect, with and without basePath and trailingSlash", options, async () => {
  for (const basePath of ["", "/base"]) {
    const slash = basePath ? "/" : "";
    await builtApp(
      {
        "package.json": manifest("one-redirect"),
        ...(basePath ? { "next.config.ts": `const nextConfig = { basePath: "${basePath}", trailingSlash: true };\nexport default nextConfig;\n` } : {}),
        "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport function proxy(request: NextRequest) {\n  if (request.nextUrl.pathname === "/admin/rewrite.txt") return NextResponse.rewrite(new URL("${basePath}/admin//report.txt", request.url));\n  if (!request.cookies.get("session")) return NextResponse.redirect(new URL("${basePath}/login${slash}", request.url));\n  return NextResponse.next();\n}\nexport const config = { matcher: ["/admin/:path*", "/admin"] };\n`,
        "public/admin/report.txt": "COVERED-FILE\n",
        "public/open/note.txt": "OPEN-FILE\n",
        "public/café.txt": "UNICODE-FILE\n",
        "app/layout.tsx": documentLayout,
        "app/page.tsx": text("Home", "home"),
        "app/login/page.tsx": text("Login", "LOGIN-PAGE"),
        "app/admin/page.tsx": text("Admin", "ADMIN-PAGE"),
        "app/about/page.tsx": text("About", "ABOUT-PAGE"),
      },
      async (dir) => {
        await withBuiltServer(dir, { framework: "start", ready: `${basePath}/` }, async (origin: string) => {
          const { request: send } = await import("node:http");
          const get = (path: string) =>
            new Promise<{ status: number; location?: string; body: string }>((done, fail) => {
              const { hostname, port } = new URL(origin);
              const req = send({ host: hostname, port, path, method: "GET", headers: { accept: "text/html", cookie: "session=1" } }, (res) => {
                let body = "";
                res.setEncoding("utf8");
                res.on("data", (chunk: string) => (body += chunk));
                res.on("end", () => done({ status: res.statusCode ?? 0, location: res.headers.location, body }));
              });
              req.on("error", fail);
              req.end();
            });
          /** Follows redirects from `path`: the 308s taken, the final status and body. */
          const follow = async (path: string) => {
            const hops: string[] = [];
            let current = path;
            for (let i = 0; i < 5; i++) {
              const answer = await get(current);
              if (answer.status < 300 || answer.status >= 400 || !answer.location) return { hops, status: answer.status, body: answer.body };
              hops.push(`${answer.status} ${answer.location.replace(origin, "")}`);
              current = new URL(answer.location, origin + current).pathname + new URL(answer.location, origin + current).search;
            }
            return { hops, status: 0, body: "" };
          };
          const b = basePath;
          // [spelling as sent, marker at the end, whether a redirect is required (the spelling isn't the path's own)]
          const rows: [string, string, boolean][] = [
            // a covered public file
            [`${b}/admin/report.txt`, "COVERED-FILE", false],
            [`${b}/%61dmin/report.txt`, "COVERED-FILE", true],
            [`${b}/admin/rep%6Frt.txt`, "COVERED-FILE", true],
            [`${b}/admin//report.txt`, "COVERED-FILE", true],
            // Without basePath the pipeline applies no slash policy yet (a known gap): a 404, not a second hop.
            ...(b ? [[`${b}/admin/report.txt/`, "COVERED-FILE", true] as [string, string, boolean]] : []),
            [`${b}/%61dmin//report.txt?x=1`, "COVERED-FILE", true],
            // an uncovered public file, and one with a non-ASCII name
            [`${b}/open/note.txt`, "OPEN-FILE", false],
            // Uncovered files: Nitro's static fast path serves any spelling it decodes, without a redirect.
            [`${b}/%6Fpen/note.txt`, "OPEN-FILE", false],
            [`${b}/open//note.txt`, "OPEN-FILE", true],
            [`${b}/caf%C3%A9.txt`, "UNICODE-FILE", false],
            [`${b}/caf%c3%a9.txt`, "UNICODE-FILE", false],
            // pages, covered and not
            [`${b}/admin${slash}`, "ADMIN-PAGE", false],
            [`${b}/%61dmin${slash}`, "ADMIN-PAGE", true],
            [`${b}/%61dmin`, "ADMIN-PAGE", true],
            [`${b}/about${slash}`, "ABOUT-PAGE", false],
            [`${b}/%61bout`, "ABOUT-PAGE", true],
          ];
          const wrong: string[] = [];
          for (const [path, marker, required] of rows) {
            const { hops, status, body } = await follow(path);
            const ok = status === 200 && body.includes(marker) && hops.length <= 1 && (!required || hops.length === 1) && hops.every((hop) => hop.startsWith("308 "));
            console.log(`one-redirect ${basePath || "(no basePath)"} ${path}: ${hops.length ? hops.join(" -> ") + " -> " : ""}${status}${body.includes(marker) ? ` ${marker}` : ""}`);
            if (!ok) wrong.push(`${path}: hops [${hops.join(", ")}], ended ${status}${body.includes(marker) ? "" : ` without ${marker}`}`);
          }
          assert.deepEqual(wrong, [], basePath || "no basePath");
          // The static guard's own redirect, reached only through a proxy rewrite to another spelling: observed.
          const rewritten = await follow(`${b}/admin/rewrite.txt`);
          console.log(`backstop ${basePath || "(no basePath)"} rewrite to ${b}/admin//report.txt: ${rewritten.hops.join(" -> ") || "(no redirect)"} -> ${rewritten.status}${rewritten.body.includes("COVERED-FILE") ? " COVERED-FILE" : ""}`);
        });
      },
    );
  }
});
// Carried next.config shapes the reviews found: each builds and serves its home page from the checkout and from a
// copy of .output in another directory, with the value its headers() computes, or fails the build loudly after a
// migration flag. A config problem must show at migration or build, never as a 500 on every request.
const headersFrom = (expr: string) => `  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "x-cfg", value: String(${expr}) }] }];\n  },\n`;
const carriedConfigs: [string, boolean, Record<string, string>, (dir: string, copy: string) => [string, string]][] = [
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
for (const [label, commonJs, files, expected] of carriedConfigs) {
  test(`carried next.config builds and serves: ${label}`, options, async () => {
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
  });
}

// A require() of a package with only an ES module entry: flagged at migration, and the build fails, loudly.
test("carried next.config fails to build: require() of an ESM-only package", options, async () => {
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
const bakedConfigFixture = (name: string, extra: Record<string, string> = {}, deps: Record<string, string> = {}) => ({
    "package.json": JSON.stringify({ name, private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", ...deps }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": text("Home", "CFG-HOME"),
    ...extra,
});
// A config that fails under next build fails this build too, naming the function and Node's error.
for (const [label, files, error] of [
    ["a lazy require of an ES module with top-level await", { "next.config.js": `module.exports = {\n${headersFrom('require("./data/async.mjs").value')}};\n`, "data/async.mjs": `export const value = await Promise.resolve("async-esm");\n` }, /next\.config's headers\(\) failed when the app builds: .*(?:top-level await|ERR_REQUIRE_ASYNC_MODULE)/],
    ["a lazy require of an import-only package", { "next.config.js": `module.exports = {\n${headersFrom('require("import-only").value')}};\n`, "import-only/package.json": JSON.stringify({ name: "import-only", version: "1.0.0", type: "module", exports: { ".": { import: "./index.js" } } }), "import-only/index.js": `export const value = "import-only";\n` }, /next\.config's headers\(\) failed when the app builds: .*(?:exports|ERR_PACKAGE_PATH_NOT_EXPORTED)/],
    // The baked rules are the server's: a client module that imports them fails the build, naming itself.
    ["a client module importing the baked config", { "next.config.js": `module.exports = {\n${headersFrom('"x"')}};\n`, "app/leak.tsx": `"use client";\nimport config from "virtual:next-to-start/config";\nexport function Leak() { return <p>{JSON.stringify(config)}</p>; }\n`, "app/page.tsx": `import { Leak } from "./leak";\nexport default function Page() { return <Leak />; }\n` }, /virtual:next-to-start\/config holds next\.config's evaluated headers\(\), redirects\(\) and rewrites\(\), which are server-only, but \S*app\/leak\.tsx imports it in the browser's bundle/],
    // module's other spellings (flagged at migration): app.config.ts has no CommonJS module, so the build fails, loudly.
    ["module[\"require\"]", { "next.config.js": `const data = module["require"]("./data.json");\nmodule.exports = {\n${headersFrom("data.a")}};\n`, "data.json": `{ "a": "bracket" }\n` }, /module is not defined/],
    // A source pattern Next.js can't parse fails its build; it fails this one too, named.
    // (the review's bad-route-source fixture, which next build refuses.)
    ["a header source that doesn't parse", { "next.config.js": `module.exports = {\n  async headers() {\n    return [{\n      source: "/unfinished(",\n      headers: [{ key: "x-extra", value: "bad-source" }],\n    }];\n  },\n};\n` }, /next\.config's headers\(\) rule 0: `source` parse failed \(Unbalanced pattern at 11\)/],
    // A rule Next.js refuses fails the build, named by function, index and field.
    ["a header value that isn't a string", { "next.config.js": `module.exports = {\n  async headers() {\n    return [{ source: "/", headers: [{ key: "x-n", value: 1 }] }];\n  },\n};\n` }, /next\.config's headers\(\) rule 0: `headers\[0\]`\.value must be a string \(got a number\)/],
  ] as const) {
  test(`build-time next.config rejects: ${label}`, options, async () => {
    const root = mkdtempSync(join(tmpdir(), "bake-fail-"));
    try {
      const deps: Record<string, string> = "import-only/package.json" in files ? { "import-only": "file:./import-only" } : {};
      for (const [path, body] of Object.entries(bakedConfigFixture("bake-fail", files as Record<string, string>, deps))) {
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
  });
}

// Build-time values, wherever and whenever the server runs.
test("next.config's headers(), redirects() and rewrites() are evaluated once when the app builds, as Next.js does", options, async () => {
  await builtApp(
    bakedConfigFixture("bake-ok", {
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
      ".env": "CONFIG_PHASE=dummy-file-phase\nNEXT_PUBLIC_CONFIG_PHASE=dummy-file-public\n",
      "app/page.tsx": `import { Client } from "./client";\nexport default function Page() { return <><p id="server-phase">{process.env.CONFIG_PHASE}</p><Client /></>; }\n`,
      "app/client.tsx": `"use client";\nexport function Client() { return <p id="client-phase">{process.env.NEXT_PUBLIC_CONFIG_PHASE}</p>; }\n`,
      "app/probe/route.ts": `export const dynamic = "force-dynamic";\nexport function GET() {\n  return Response.json({ static: process.env.CONFIG_PHASE, dynamic: Reflect.get(process.env, "CONFIG_PHASE"), absent: Reflect.get(process.env, "CONFIG_PHASE_SERVER_ONLY") ?? null, serverOnly: process.env.CONFIG_PHASE_SERVER_ONLY });\n}\n`,
      "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() { const response = NextResponse.next(); response.headers.set("x-proxy-phase", process.env.CONFIG_PHASE ?? "missing"); return response; }\n`,
      "next.config.js": `const { appendFileSync } = require("node:fs");\nconst { PHASE_PRODUCTION_SERVER } = require("next/constants");\nmodule.exports = (phase) => {\n  appendFileSync(require("node:path").join(__dirname, "phases.log"), phase + "\\n");\n  const server = phase === PHASE_PRODUCTION_SERVER;\n  const realEnv = process.env.CONFIG_PHASE;\n  return {\n    env: { CONFIG_PHASE: server ? "server" : "build", NEXT_PUBLIC_CONFIG_PHASE: server ? "CLIENT_PHASE_server-public" : "CLIENT_PHASE_build-public", CONFIG_PHASE_SERVER_ONLY: "DUMMY-CONFIG-SERVER-ONLY-MARKER", CONFIG_PHASE_UNUSED: "DUMMY-CONFIG-UNUSED-MARKER" },\n    async headers() {\n      return [{ source: "/", headers: [{ key: "x-phase", value: phase }, { key: "x-server-branch", value: String(server) }, { key: "x-config-real-env", value: realEnv }] }];\n    },\n  };\n};\n`,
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
        const probe = await request(origin, "/probe");
        assert.equal(probe.status, 200);
        seen = [
          home.status, home.headers["x-phase"], home.headers["x-server-branch"], home.headers["x-config-real-env"],
          home.headers["x-proxy-phase"],
          /<p id="server-phase">([^<]*)<\/p>/.exec(home.body)?.[1],
          /<p id="client-phase">([^<]*)<\/p>/.exec(home.body)?.[1],
          JSON.parse(probe.body),
        ];
      });
      const publicDir = framework === "next" ? ".next/static" : ".output/public";
      const assets = filesUnder(join(root, publicDir));
      assert.ok(assets.some(file => /\.m?js$/.test(file)));
      assert.ok(assets.some(file => /\.m?js$/.test(file) && readFileSync(file, "utf8").includes("CLIENT_PHASE_build-public")));
      for (const file of assets)
        assert.doesNotMatch(readFileSync(file, "utf8"), /DUMMY-CONFIG-(?:UNUSED|SERVER-ONLY)-MARKER/, file);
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
    assert.deepEqual(start, [200, "phase-production-build", "false", "dummy-file-phase", "build", "build", "CLIENT_PHASE_build-public", {
      static: "build", dynamic: "dummy-file-phase", absent: null, serverOnly: "DUMMY-CONFIG-SERVER-ONLY-MARKER",
    }], "the migrated app: the build phase's result");
    assert.deepEqual(next, start, "the same as next start");
    assert.ok(nextPhases.includes("phase-production-server"), `next start loads the config with the server phase: ${nextPhases.join(", ")}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// next.config headers() reach public files as on Next.js 16.2 (measured on macOS; tests/tools/static-headers/): every
// matching rule on every answer the static server gives for a file (GET, HEAD, a 304 for either validator, a Range
// answer, a directory's index, an escaped spelling, a precompressed variant, a build asset), a rule's Cache-Control
// winning and Next.js's public, max-age=0 otherwise, has/missing deciding on the request a page would see (no internal
// header a client sends), every Set-Cookie, Vary merged. Headers only: what describes the bytes (ETag, Content-Length,
// -Range, -Encoding) stays the static server's, and an app's own answer is never taken for a file's. An app without
// proxy.ts on the built server (with and without basePath), an isolated .output and vite dev (with and without
// basePath); a file proxy.ts covers keeps its own metadata.
test("next.config headers() reach public files and build assets, as on Next.js: built, an isolated .output and vite dev", options, async () => {
  const logo = `<svg xmlns="http://www.w3.org/2000/svg"/>\n`;
  const banner = "PNG-0123456789";
  const big = "BIG-".repeat(200);
  const rules = (extra: string) => `  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "x-sec", value: "on" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Set-Cookie", value: "a=1" }] },
      { source: "/:path*", headers: [{ key: "Set-Cookie", value: "b=2" }] },
      { source: "/logo.svg", headers: [{ key: "Cache-Control", value: "public, max-age=123" }, { key: "ETag", value: '"rule"' }, { key: "Content-Length", value: "1" }, { key: "Content-Encoding", value: "x-rule-encoding" }, { key: "Vary", value: "x-rule" }] },
      { source: "/secret.txt", headers: [{ key: "ETag", value: '"rule"' }, { key: "Content-Length", value: "1" }] },
      { source: "/logo.svg", has: [{ type: "cookie", key: "session" }], headers: [{ key: "x-variant", value: "signed-in" }] },
      { source: "/logo.svg", has: [{ type: "header", key: "x-next-path-prefix" }], headers: [{ key: "x-forged", value: "yes" }] },
      // A required header a cookie fills: a value no response can carry fails the request, as Next.js does.
      { source: "/:path*", has: [{ type: "cookie", key: "who" }], headers: [{ key: "x-who", value: ":who" }] },
      // An exact rule on an escaped name, and a capture.
      { source: "/%20lead.txt", headers: [{ key: "x-exact", value: "lead" }] },
      { source: "/:file", headers: [{ key: "x-file", value: ":file" }] },
      // A source cache rule on a rewrite's source (the proxy app's /go).
      { source: "/go", headers: [{ key: "Cache-Control", value: "public, max-age=600" }] },
      // A numeric param in a key: a dynamic name, not sent (a warning), never a build failure.
      { source: "/n/(.*)", headers: [{ key: "x-:0", value: "1" }, { key: "x-numeric", value: "1" }] },
    ];
  },
${extra}`;
  const rewrites = `  async rewrites() {\n    return [{ source: "/alias.svg", destination: "/logo.svg" }];\n  },\n`;
  const app = (basePath: string) => ({
    "package.json": manifest("static-headers"),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": `"use client";\nexport default function Page() { return <p>home</p>; }\n`,
    // An app answer with a file's look (an ETag, no Cache-Control): never taken for a file's.
    "app/tagged/route.ts": `export function GET() { return new Response("app", { headers: { etag: '"same"' } }); }\n`,
    "next.config.mjs": `export default {\n${basePath ? `  basePath: "${basePath}",\n` : ""}${rules(rewrites)}};\n`,
    "public/logo.svg": logo,
    "public/banner.png": banner,
    "public/big.txt": big,
    "public/docs/index.html": "<!doctype html><p>docs</p>\n",
    "public/ruled.txt": "RULED\n",
    "public/early.txt": "THE-FILE\n",
    // Real files the router has no path for: a name that starts, and one that ends, with a space.
    "public/ lead.txt": "LEAD\n",
    "public/trail.txt ": "TRAIL\n",
    ...Object.fromEntries(Object.entries(publicDotFiles).map(([name, content]) => [`public/${name}`, content])),
  });
  const spaced = ["/%20lead.txt", "/trail.txt%20"];
  // What Next.js answers for those, measured on the same fixture before it's migrated.
  type SpacedSeen = { status: number; body: string; sec: string | null; exact: string | null; file: string | null };
  const spacedSeen = (response: Response, body: string): SpacedSeen =>
    ({ status: response.status, body, sec: response.headers.get("x-sec"), exact: response.headers.get("x-exact"), file: response.headers.get("x-file") });
  const nextSpaced = new Map<string, SpacedSeen>();
  const nextFailed = new Map<string, string>();
  const nextDot = new Map<string, number>();
  // What a client gets for a request whose configured header can't be sent: a status, or a broken connection (Next.js
  // throws ERR_INVALID_CHAR writing it). Raw, uncompressed, so a cut-off body shows as what it is.
  const failedAnswer = (origin: string, path: string) =>
    new Promise<string>((done) => {
      const req = get(new URL(path, origin), { headers: { cookie: "who=%E6%9D%B1", "accept-encoding": "identity" }, timeout: 15000 }, (response) => {
        let bytes = 0;
        response.on("data", (chunk: Buffer) => { bytes += chunk.length; });
        response.on("end", () => done(`${response.statusCode}${response.headers["x-who"] === undefined ? "" : " with x-who"}`));
        response.on("error", (error: NodeJS.ErrnoException) => done(`${response.statusCode} then ${error.code ?? error.message} after ${bytes} bytes`));
        response.on("aborted", () => done(`${response.statusCode} then aborted after ${bytes} bytes`));
      });
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.on("error", (error: NodeJS.ErrnoException) => done(`no response: ${error.code ?? error.message}`));
    });
  const measureNext = async (dir: string) => {
    run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
    await withBuiltServer(dir, { framework: "next", exactNextNetwork: true }, async (origin: string) => {
      for (const path of spaced) {
        const { response, body } = await fetchFile(origin, path);
        nextSpaced.set(path, spacedSeen(response, body));
      }
      for (const path of ["/", "/logo.svg"]) nextFailed.set(path, await failedAnswer(origin, path));
      for (const path of publicDotPaths) for (const method of ["GET", "HEAD"] as const) {
        const { response, body } = await fetchFile(origin, path, { method });
        nextDot.set(`${method} ${path}`, response.status);
        if (path === publicDotServed) {
          assert.equal(response.status, 200, `Next 16.2 ${method} ${path}: a dot directory's file is served`);
          assert.equal(body, method === "HEAD" ? "" : "DOT-WELLKNOWN-BYTES\n", `Next 16.2 ${method} ${path}: the file's bytes`);
        } else assert.doesNotMatch(body, publicDotBytes, `Next 16.2 ${method} ${path}: the file's bytes must never be sent`);
        if (method === "HEAD") assert.equal(body, "", `Next 16.2 HEAD ${path}: no body`);
        console.log(`Next 16.2 hidden public file ${method} ${path}:`, JSON.stringify({ status: response.status, cacheControl: response.headers.get("cache-control"), contentType: response.headers.get("content-type"), body: body.slice(0, 100) }));
      }
      console.log("Next 16.2: a header a cookie fills with a value no response can carry:", JSON.stringify(Object.fromEntries(nextFailed)));
    });
  };
  // The precompressed variant, real gzip bytes (fixture files are text); and a Nitro route rule that answers before the
  // static handler at a public file's URL (an earlier responder).
  const addGzip = (base: string) => (dir: string) => {
    writeFileSync(join(dir, "public/big.txt.gz"), gzipSync(big));
    const vite = join(dir, "vite.config.ts");
    const text = readFileSync(vite, "utf8");
    // An earlier responder that answers 200 at a public file's URL, with a file's look: a Nitro plugin over the server.
    writeFileSync(join(dir, "src/start/early.ts"), 'import { definePlugin } from "nitro";\nexport default definePlugin((nitro) => {\n  const fetch = nitro.fetch;\n  nitro.fetch = (request) => (new URL(request.url).pathname.endsWith("/early.txt") ? new Response("EARLY", { headers: { etag: \'"same"\' } }) : fetch(request));\n});\n');
    // The formatter may have respaced and requoted the call: matched loosely.
    assert.match(text, /nitro\(\{\s*/);
    const routed = text.replace(/nitro\(\{\s*/, (start) => `${start}routeRules: { "/ruled.txt": { redirect: "${base}/logo.svg" } }, `);
    assert.match(routed, /plugins: \[\s*['"]/);
    writeFileSync(vite, routed.replace(/plugins: \[(\s*)(['"])/, (_all, space: string, quote: string) => `plugins: [${space}${quote}./src/start/early.ts${quote}, ${quote}`));
  };
  const fetchFile = async (origin: string, path: string, init: RequestInit = {}) => {
    const response = await fetch(origin + path, { redirect: "manual", ...init });
    return { response, body: init.method === "HEAD" ? "" : await response.text() };
  };
  const ruledAlways = (where: string, response: Response) => {
    assert.deepEqual([response.headers.get("x-sec"), response.headers.get("x-frame-options")], ["on", "DENY"], `${where}: the rules`);
    const cookies = response.headers.getSetCookie().map((line) => line.split(";")[0]);
    assert.deepEqual(cookies.filter((c) => c === "a=1" || c === "b=2").sort(), ["a=1", "b=2"], `${where}: every Set-Cookie, once`);
  };
  // Hidden public files are refused with Next.js's status and never the file's bytes; a dot directory such as
  // .well-known serves a normal file, as Next.js does.
  const checkHiddenPublic = async (where: string, origin: string, base: string) => {
    for (const path of publicDotPaths) for (const method of ["GET", "HEAD"] as const) {
      const dot = await fetchFile(origin, `${base}${path}`, { method });
      // `next dev` answers a hidden public file 400 where `next start` answers 500 (measured on 16.4.6); vite dev answers as next dev does.
      assert.equal(dot.response.status, where.startsWith("vite dev") && path !== publicDotServed ? 400 : nextDot.get(`${method} ${path}`), `${where} ${method} ${path}: Next.js's status`);
      if (path === publicDotServed) assert.equal(dot.body, method === "HEAD" ? "" : "DOT-WELLKNOWN-BYTES\n", `${where} ${method} ${path}: the dot directory's file is served`);
      else assert.doesNotMatch(dot.body, publicDotBytes, `${where} ${method} ${path}: the file's bytes must never be sent`);
      if (method === "HEAD") assert.equal(dot.body, "", `${where} ${method} ${path}: HEAD has no body`);
    }
  };
  // vite dev's known gap (measured): Nitro's dev middleware serves a public file whose extension isn't on its asset
  // list (nitro's ASSET_EXT_RE: .txt, .html, .json...) itself, before Vite's public-file middleware, so it gets no
  // rules there. Logged, not asserted, until fixed.
  const devGaps: string[] = [];
  const NITRO_DEV_ASSET_EXT = /^(?:[jt]sx?|mjs|cjs|css|s[ac]ss|less|styl|vue|svelte|astro|mdx?|map|wasm|png|jpe?g|gif|svg|webp|avif|ico|bmp|woff2?|ttf|otf|eot|mp[34]|webm|wav|ogg|m4a)$/i;
  const check = async (where: string, origin: string, base: string, mode: "built" | "dev") => {
    await checkHiddenPublic(where, origin, base);
    // In vite dev, a file Nitro's dev middleware takes (its extension isn't on Nitro's asset list) is a known gap.
    const ruled = (label: string, response: Response) => {
      const ext = new URL(response.url).pathname.replace(/%20$/, "").match(/\.([a-z0-9]+)$/i)?.[1] ?? "";
      if (mode === "dev" && !NITRO_DEV_ASSET_EXT.test(ext) && response.headers.get("x-sec") === null) devGaps.push(label);
      else ruledAlways(label, response);
    };
    // GET: the rules; the rule's Cache-Control; the file's own ETag, length and encoding; Vary merged.
    const got = await fetchFile(origin, `${base}/logo.svg`);
    ruled(`${where} GET`, got.response);
    assert.deepEqual([got.response.status, got.body], [200, logo], `${where}: the file`);
    assert.equal(got.response.headers.get("cache-control"), "public, max-age=123", `${where}: a rule's Cache-Control wins`);
    const etag = got.response.headers.get("etag");
    const modified = got.response.headers.get("last-modified");
    assert.ok(etag && etag !== '"rule"', `${where}: the file's ETag (${etag})`);
    assert.ok(modified, `${where}: Last-Modified`);
    assert.notEqual(got.response.headers.get("content-encoding"), "x-rule-encoding", `${where}: no rule's Content-Encoding`);
    const length = got.response.headers.get("content-length");
    if (length !== null) assert.equal(Number(length), Buffer.byteLength(logo), `${where}: the file's length`);
    const vary = got.response.headers.get("vary") ?? "";
    assert.match(vary, /x-rule/i, `${where}: the rule's Vary`);
    // HEAD: the same headers, no body.
    const head = await fetchFile(origin, `${base}/logo.svg`, { method: "HEAD" });
    ruled(`${where} HEAD`, head.response);
    assert.equal(head.response.headers.get("etag"), etag, `${where} HEAD`);
    // Real 304s, for either validator: the rules, and the same Vary as the 200 (Nitro and Vite send no ETag on one).
    // If-Modified-Since a second after Last-Modified: Nitro compares against the file's mtime in milliseconds, so its
    // own Last-Modified (whole seconds) gets a 200 (logged below; a difference from Next.js, README).
    if (mode === "built") {
      const own = await fetchFile(origin, `${base}/logo.svg`, { headers: { "if-modified-since": modified ?? "" } });
      console.log(`If-Modified-Since = Last-Modified, ${where}:`, own.response.status);
    }
    const later = modified ? new Date(Date.parse(modified) + 1000).toUTCString() : "";
    for (const [name, value] of [["if-none-match", etag], ["if-modified-since", later]] as const) {
      if (mode === "dev" && name === "if-modified-since") continue; // vite dev's file server answers If-None-Match only
      const notModified = await fetchFile(origin, `${base}/logo.svg`, { headers: { [name]: value ?? "" } });
      assert.equal(notModified.response.status, 304, `${where}: ${name}`);
      ruled(`${where} 304 (${name})`, notModified.response);
      assert.equal(notModified.response.headers.get("vary") ?? "", vary, `${where}: 304's Vary is the 200's`);
    }
    // Ranges answer as Next.js does: 206 with Content-Range; in dev Next renders 416 for an unsatisfiable range, while
    // a production build of an App Router-only app falls back to Next's 500 "Internal Server Error" with Content-Range.
    const range = await fetchFile(origin, `${base}/banner.png`, { headers: { range: "bytes=0-3" } });
    const unsatisfiable = await fetchFile(origin, `${base}/banner.png`, { headers: { range: "bytes=100-200" } });
    assert.deepEqual([range.response.status, range.response.headers.get("content-range"), range.body], [206, `bytes 0-3/${banner.length}`, banner.slice(0, 4)], `${where}: 206`);
    if (mode === "dev") {
      assert.deepEqual([unsatisfiable.response.status, unsatisfiable.response.headers.get("content-range")], [416, `bytes */${banner.length}`], `${where}: 416`);
    } else {
      assert.deepEqual([unsatisfiable.response.status, unsatisfiable.response.headers.get("content-range"), unsatisfiable.body], [500, `bytes */${banner.length}`, "Internal Server Error"], `${where}: Next's 500 error fallback`);
    }
    ruled(`${where} Range`, range.response);
    ruled(`${where} unsatisfiable Range`, unsatisfiable.response);
    // Identity and precompressed: the bytes and encoding the server chose, the rules on both.
    const identity = await fetch(`${origin}${base}/big.txt`, { headers: { "accept-encoding": "identity" } });
    assert.deepEqual([identity.status, identity.headers.get("content-encoding"), await identity.text()], [200, null, big], `${where}: identity`);
    ruled(`${where} identity`, identity);
    const gzipped = await fetchFile(origin, `${base}/big.txt`, { headers: { "accept-encoding": "gzip" } });
    if (mode === "built") assert.equal(gzipped.response.headers.get("content-encoding"), "gzip", `${where}: Nitro's precompressed variant`);
    assert.deepEqual([gzipped.response.status, gzipped.body], [200, big], `${where}: the file's bytes, decoded`);
    ruled(`${where} gzip`, gzipped.response);
    const direct = await fetch(`${origin}${base}/big.txt.gz`, { headers: { "accept-encoding": "identity" } });
    assert.equal(direct.status, 200, `${where}: the .gz file itself`);
    await direct.arrayBuffer();
    ruled(`${where} .gz`, direct);
    // has decides on the request a page would see: a cookie counts; a client-sent internal header doesn't.
    const signedIn = await fetchFile(origin, `${base}/logo.svg`, { headers: { cookie: "session=1" } });
    assert.equal(signedIn.response.headers.get("x-variant"), "signed-in", where);
    assert.equal(got.response.headers.get("x-variant"), null, where);
    assert.doesNotMatch(signedIn.response.headers.get("vary") ?? "", /cookie/i, `${where}: no Vary: Cookie, as on Next.js`);
    const forged = await fetchFile(origin, `${base}/logo.svg`, { headers: { "x-next-path-prefix": "/admin" } });
    assert.equal(forged.response.headers.get("x-forged"), null, `${where}: an internal header a client sent decides nothing`);
    // A directory's index, and a build asset the page loads.
    const index = await fetchFile(origin, `${base}/docs/index.html`);
    ruled(`${where} index.html`, index.response);
    if (mode === "built") {
      const directory = await fetchFile(origin, `${base}/docs/`);
      assert.equal(directory.response.status, 200, `${where}: /docs/`);
      ruled(`${where} /docs/`, directory.response);
      const html = (await fetchFile(origin, base || "/")).body;
      const asset = /\/(?:[^"'\s]*\/)?(?:assets|_next\/static)\/[^"'\s]+\.js/.exec(html)?.[0];
      assert.ok(asset, `${where}: a build asset on the page`);
      for (const method of ["GET", "HEAD"]) {
        const built = await fetchFile(origin, asset, { method });
        assert.equal(built.response.status, 200, `${where} ${method} ${asset}`);
        ruled(`${where} ${method} ${asset}`, built.response);
      }
    }
    // An escaped spelling: the file (with the rules, matched on its one spelling) or a redirect to its one spelling.
    const escaped = await fetchFile(origin, `${base}/%6Cogo.svg`);
    if (escaped.response.status === 200) {
      assert.equal(escaped.body, logo, `${where} /%6Cogo.svg`);
      ruled(`${where} /%6Cogo.svg`, escaped.response);
      assert.equal(escaped.response.headers.get("cache-control"), "public, max-age=123", `${where} /%6Cogo.svg`);
    } else assert.deepEqual([escaped.response.status, escaped.response.headers.get("location")], [308, `${base}/logo.svg`], `${where}: /%6Cogo.svg`);
    // A next.config rewrite to a public file, in an app without proxy.ts: the app's 404 (Next.js serves the file; a
    // listed difference, as before this change: the reachability replay); a missing file is the app's 404; both get the
    // rules once.
    const alias = await fetchFile(origin, `${base}/alias.svg`);
    assert.equal(alias.response.status, 404, `${where}: /alias.svg`);
    assert.doesNotMatch(alias.body, /<svg xmlns/, `${where}: /alias.svg`);
    ruled(`${where} /alias.svg`, alias.response);
    const missing = await fetchFile(origin, `${base}/nope.png`);
    assert.equal(missing.response.status, 404, `${where}: /nope.png`);
    assert.doesNotMatch(missing.body, /PNG-|<svg/, `${where}: /nope.png`);
    ruled(`${where} /nope.png`, missing.response);
    // An app's own answers: a route that looks like a file (an ETag), and a POST to a file's URL. The page pipeline's
    // rules, as on Next.js, but nothing of a file's: no public, max-age=0, its own ETag, its own body.
    const tagged = await fetchFile(origin, `${base}/tagged`);
    assert.deepEqual([tagged.response.status, tagged.body, tagged.response.headers.get("etag")], [200, "app", '"same"'], `${where}: /tagged`);
    assert.notEqual(tagged.response.headers.get("cache-control"), "public, max-age=0", `${where}: /tagged isn't a file`);
    const posted = await fetchFile(origin, `${base}/logo.svg`, { method: "POST" });
    assert.notEqual(posted.response.status, 200, `${where}: POST /logo.svg`);
    assert.notEqual(posted.body, logo, `${where}: POST /logo.svg`);
    if (mode === "built") {
      // An earlier responder at a public file's URL (a Nitro route rule): its answer, with the rules every response
      // gets (as Next.js sends them with a redirect), and nothing of the file's.
      const ruledFile = await fetchFile(origin, `${base}/ruled.txt`);
      assert.ok([301, 302, 307, 308].includes(ruledFile.response.status), `${where}: the route rule answers (${ruledFile.response.status})`);
      ruledAlways(`${where} /ruled.txt (the route rule's answer)`, ruledFile.response);
      assert.deepEqual([ruledFile.response.headers.get("cache-control"), ruledFile.response.headers.get("accept-ranges")], [null, null], `${where}: the route rule's answer isn't the file's`);
      // One that answers 200 with an ETag at a file's URL: its answer and its ETag, the rules every response gets, and
      // nothing of a file's (no public, max-age=0).
      const early = await fetchFile(origin, `${base}/early.txt`);
      assert.deepEqual([early.response.status, early.body, early.response.headers.get("etag")], [200, "EARLY", '"same"'], `${where}: the earlier responder`);
      ruledAlways(`${where} /early.txt (the earlier responder's answer)`, early.response);
      assert.deepEqual([early.response.headers.get("cache-control"), early.response.headers.get("accept-ranges")], [null, null], `${where}: /early.txt isn't a file's answer`);
    }
    // A required header a request fills with bytes no response can carry: never answered without it. The page and the
    // file answer as Next.js does (its status, measured on the same fixture); a Latin-1 value is sent.
    if (!base)
      for (const path of ["/", "/logo.svg"]) {
        const ours = await failedAnswer(origin, path);
        console.log(`a header that can't be sent, ${where} ${path}:`, JSON.stringify({ next: nextFailed.get(path), ours }));
        assert.equal(ours, nextFailed.get(path), `${where} ${path}: a header that can't be sent, as Next.js answers`);
      }
    // The failed answer is never cached, and the URL answers normally for the next request.
    for (const path of [base || "/", `${base}/logo.svg`]) {
      const bad = await fetchFile(origin, path, { headers: { cookie: "who=%E6%9D%B1" } });
      assert.deepEqual([bad.response.status, bad.response.headers.get("cache-control"), bad.response.headers.get("x-sec")], [500, "no-store", null], `${where} ${path}: the failure isn't cacheable`);
      const clean = await fetchFile(origin, path);
      assert.equal(clean.response.status, 200, `${where} ${path}: a clean request after it`);
      ruled(`${where} ${path} after a failure`, clean.response);
      assert.notEqual(clean.response.headers.get("cache-control"), "no-store", `${where} ${path}`);
    }
    // A numeric-param key isn't sent; the rule's other header is.
    const numbered = await fetchFile(origin, `${base}/n/abc`);
    assert.deepEqual([numbered.response.headers.get("x-abc"), numbered.response.headers.get("x-numeric")], [null, "1"], `${where}: x-:0`);
    const latin = await fetchFile(origin, `${base}/logo.svg`, { headers: { cookie: "who=caf%C3%A9" } });
    assert.deepEqual([latin.response.status, latin.response.headers.get("x-who")], [200, "café"], `${where}: a Latin-1 value`);
    // A real file whose name the router has no path for: what Next.js answers (status, bytes, the catch-all rule).
    if (!base && mode === "built")
      for (const path of spaced) {
        const ours = await fetchFile(origin, path);
        assert.deepEqual(spacedSeen(ours.response, ours.body), nextSpaced.get(path), `${where} ${path}, Next.js beside it`);
      }
  };
  for (const base of ["", "/base"]) {
    await builtApp(app(base), async (dir) => {
      await withBuiltServer(dir, { framework: "start" }, (origin: string) => check(`built${base}`, origin, base, "built"));
      await withBuiltServer(dir, { framework: "dev" }, (origin: string) => check(`vite dev${base}`, origin, base, "dev"));
      if (base) return;
      const copy = mkdtempSync(join(tmpdir(), "static-headers-output-"));
      try {
        cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
        await withBuiltServer(copy, { framework: "start" }, (origin: string) => check("isolated .output", origin, base, "built"));
      } finally {
        rmSync(copy, { recursive: true, force: true });
      }
    }, addGzip(base), undefined, base ? undefined : measureNext);
  }
  console.log("vite dev gaps (no rules on these):", JSON.stringify(devGaps));
  // A file proxy.ts covers: answered by the migration's own file server, with its own ETag and length, never a rule's.
  let nextCookies: Record<string, string[]> = {};
  // Continuation (/cookie.txt), terminal (/term-cookie) and recursive (/go-cookie): each measured on Next.js.
  const cookiesOn = async (origin: string) => {
    const out: Record<string, string[]> = {};
    for (const path of ["/cookie.txt", "/term-cookie", "/go-cookie"]) {
      const response = await fetch(`${origin}${path}`);
      await response.arrayBuffer();
      out[path] = response.headers.getSetCookie();
    }
    return out;
  };

  await builtApp({
    "package.json": manifest("static-headers-proxy"),
    "app/layout.tsx": documentLayout,
    "app/page.tsx": `export default function Page() { return <p>home</p>; }\n`,
    // /go rewrites to the covered file, which proxy.ts sees again: a recursive rewrite that lands on a file. /go-stop
    // rewrites to a covered file whose proxy.ts answers 200 itself (not the file). /cookie.txt: proxy.ts sets a cookie
    // of the same name as a rule's.
    "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/go") return NextResponse.rewrite(new URL("/secret.txt", request.url));
  if (path === "/go-stop") return NextResponse.rewrite(new URL("/stop.txt", request.url));
  if (path === "/stop.txt") return new Response("PROXY-STOP", { status: 200 });
  // Terminal: proxy.ts answers itself with a cookie. Recursive: a rewrite onto /cookie.txt, whose run sets a=proxy.
  if (path === "/term-cookie") return new Response("TERM", { headers: { "set-cookie": "a=term; Path=/" } });
  if (path === "/go-cookie") return NextResponse.rewrite(new URL("/cookie.txt", request.url));
  const response = NextResponse.next();
  if (path === "/cookie.txt") response.cookies.set("a", "proxy");
  return response;
}
export const config = { matcher: ["/secret.txt", "/go", "/go-stop", "/stop.txt", "/cookie.txt", "/term-cookie", "/go-cookie"] };
`,
    "public/stop.txt": "STOP-FILE\n",
    "public/cookie.txt": "COOKIE-FILE\n",
    "next.config.mjs": `export default {\n${rules("")}};\n`,
    "public/secret.txt": "SECRET-FILE\n",
  }, async (dir) => {
    for (const [mode, framework] of [["built", "start"], ["vite dev", "dev"]] as const)
      await withBuiltServer(dir, { framework }, async (origin: string) => {
        const file = await fetchFile(origin, "/secret.txt");
        assert.deepEqual([file.response.status, file.body], [200, "SECRET-FILE\n"], `${mode}: the covered file`);
        ruledAlways(`${mode} covered`, file.response);
        const etag = file.response.headers.get("etag");
        assert.ok(etag && etag !== '"rule"', `${mode}: its own ETag (${etag})`);
        const length = file.response.headers.get("content-length");
        if (length !== null) assert.equal(length, String(Buffer.byteLength("SECRET-FILE\n")), `${mode}: its own length`);
        const notModified = await fetchFile(origin, "/secret.txt", { headers: { "if-none-match": etag ?? "" } });
        assert.equal(notModified.response.status, 304, `${mode}: covered 304`);
        ruledAlways(`${mode} covered 304`, notModified.response);
        // A bad value on the rewrite: a no-store 500, never the source's public Cache-Control; then a clean request.
        const badGo = await fetchFile(origin, "/go", { headers: { cookie: "who=%E6%9D%B1" } });
        assert.deepEqual([badGo.response.status, badGo.response.headers.get("cache-control"), badGo.body], [500, "no-store", ""], `${mode}: /go with a bad value`);
        const rewritten = await fetchFile(origin, "/go");
        assert.deepEqual([rewritten.response.status, rewritten.body], [200, "SECRET-FILE\n"], `${mode}: /go lands on the file`);
        ruledAlways(`${mode} /go`, rewritten.response);
        assert.equal(rewritten.response.headers.get("etag"), etag, `${mode}: /go keeps the file's ETag`);
        const rewrittenLength = rewritten.response.headers.get("content-length");
        if (rewrittenLength !== null) assert.equal(rewrittenLength, String(Buffer.byteLength("SECRET-FILE\n")), `${mode}: /go keeps its length`);
        // A covered destination whose proxy.ts answers 200 itself: that answer, with the rules as an app response gets
        // them, never a file's (no public, max-age=0).
        const stopped = await fetchFile(origin, "/go-stop");
        assert.deepEqual([stopped.response.status, stopped.body], [200, "PROXY-STOP"], `${mode}: /go-stop`);
        assert.equal(stopped.response.headers.get("x-sec"), "on", `${mode}: /go-stop's rules`);
        assert.notEqual(stopped.response.headers.get("cache-control"), "public, max-age=0", `${mode}: /go-stop isn't a file`);
        // A rule's cookie and proxy.ts's of the same name: as Next.js sends them.
        const cookies = await cookiesOn(origin);
        console.log(`same-name cookies, ${mode}:`, JSON.stringify({ next: nextCookies, ours: cookies }));
        assert.deepEqual(cookies, nextCookies, `${mode}: rule cookies with proxy.ts's (continuation, terminal, recursive), as on Next.js`);
      });
  }, undefined, undefined, async (dir) => {
    run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
    await withBuiltServer(dir, { framework: "next", exactNextNetwork: true }, async (origin: string) => {
      nextCookies = await cookiesOn(origin);
    });
  });
});

/** Every file under `dir`. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)]));
}

// Next.js 16.2's answers, measured on macOS with tests/tools/param-encoding.mjs (`node tests/tools/param-encoding.mjs <dir>`):
// for /one/[slug], /many/[...parts] and /optional/[[...parts]], a page (its layout, generateMetadata, and a client
// component's useParams() and usePathname()), a route handler (/handler-<shape>/...), a next.config headers() rule and a
// redirects() rule (/header/..., /redirect/...), and one client navigation by a <Link href="/one/..%2F..">.
// Every answer the migrated app gives otherwise is listed in fixtures/param-encoding/differences.json (why: README, "Route
// params are spelled as in Next.js 16.2"); any other difference fails the test. They're the path policy's answers (a 308
// to the one spelling, a refused edge-whitespace segment), the refused client navigation into /one/..%2F.. (a document load
// of it is a row of the table and matches), the optional catch-all's layout planned twice, and next.config's rule filler.
// vite dev also answers 404 for a path with %00 (its static middleware, README): differences-vite-dev.json, over those.
const paramFixture = (name: string): Record<string, string | null> => JSON.parse(readFileSync(new URL(`./fixtures/param-encoding/${name}`, import.meta.url), "utf8"));
const PARAM_DIFFERENCES = paramFixture("differences.json");
const PARAM_DIFFERENCES_DEV = Object.fromEntries(Object.entries({ ...PARAM_DIFFERENCES, ...paramFixture("differences-vite-dev.json") }).filter(([, value]) => value !== null));

test("route params reach pages, layouts, generateMetadata, route handlers and useParams() as on Next.js 16.2: built, an isolated .output, vite dev, and a client navigation", options, async () => {
  const next = JSON.parse(readFileSync(new URL("./fixtures/param-encoding/next-16.2.json", import.meta.url), "utf8"));
  const root = mkdtempSync(join(tmpdir(), "next-to-start-params-"));
  const isolated = mkdtempSync(join(tmpdir(), "next-to-start-params-output-"));
  try {
    writeParamFixture(root);
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    buildMigrated(root);
    run(root, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    // The built server alone, away from the app and its node_modules (a Docker image's copy).
    cpSync(join(root, ".output"), join(isolated, ".output"), { recursive: true, dereference: true });
    const modes: [string, string, string][] = [["built", root, "start"], ["isolated .output", isolated, "start"], ["vite dev", root, "dev"]];
    for (const [mode, dir, framework] of modes) {
      const ours = await withBuiltServer(dir, { framework, cwd: dir }, async (origin: string) => ({
        rows: await paramTable(origin, true),
        navigation: await paramNavigation(root, origin),
      }));
      assert.deepEqual(paramDifferences(next, ours), framework === "dev" ? PARAM_DIFFERENCES_DEV : PARAM_DIFFERENCES, `${mode}: the rows that differ from Next.js 16.2`);
      // The one value this change is about, spelled out: a page's one-segment param keeps its escaped /.
      assert.equal(ours.rows["one/..%2F.."].page.page.slug, "..%2F..", mode);
      assert.deepEqual(ours.rows["one/..%2F.."].handler.params, { slug: "../.." }, mode);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(isolated, { recursive: true, force: true });
  }
});

// The fixture: the root layout computes <html lang>, so the root route's beforeLoad calls its
// loadDocumentAttributes server function on every client navigation. A client <Link> to a URL no page matches renders
// the root layout around the 404 on Next.js 16.2: the same on the built server and vite dev, in Chromium, with no
// error screen and no console error, Next beside it on the same fixture. Also measured here (logged, a README line and
// a card if they differ, not this row's assertion): a Range request for a public file on each built server.
test("a client link to an unmatched URL renders the root layout around the 404 when the root computes <html lang>, as on Next.js", options, async () => {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-root-not-found-"));
  const checkDisk = () => {
    if (process.platform !== "darwin") return;
    const disk = spawnSync("df", ["-g", dir], { encoding: "utf8" });
    assert.equal(disk.status, 0, disk.stderr);
    assert.ok(Number(disk.stdout.trim().split("\n").at(-1)?.trim().split(/\s+/)[3]) >= 22, "need 22 GiB free before install/build");
  };
  const banner = "PNG-0123456789";
  const pkg = JSON.parse(manifest("root-not-found"));
  pkg.devDependencies = { ...pkg.devDependencies, playwright: "1.65.1" };
  const files: Record<string, string> = {
    "package.json": JSON.stringify(pkg),
    // The language comes from a function, so the migration computes it (loadDocumentAttributes), not a literal.
    "app/layout.tsx": `import { Hydrated } from "./hydrated";
async function locale() { return "fr"; }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await locale()}>
      <body><p data-fixture="root">root</p><Hydrated />{children}</body>
    </html>
  );
}
`,
    "app/hydrated.tsx": `"use client";
import { useEffect } from "react";
export function Hydrated() { useEffect(() => { document.documentElement.dataset.hydrated = "yes"; }, []); return null; }
`,
    "app/page.tsx": `import Link from "next/link";
export default function Home() { return <nav><Link prefetch={false} href="/nope">nope</Link><Link prefetch={false} href="/docs/nope">docs nope</Link></nav>; }
`,
    "app/not-found.tsx": `export default function NotFound() { return <p data-fixture="missing">missing</p>; }
`,
    "public/banner.png": banner,
  };
  type Seen = { url: string; lang: string | null; markers: string[]; sameDocument: boolean; errors: string[] };
  type Route = { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> };
  const navigate = async (origin: string, side: string): Promise<Record<string, Seen>> => {
    const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
    const browser = await chromium.launch();
    const out: Record<string, Seen> = {};
    try {
      for (const [name, path] of [["nope", "/nope"], ["docs nope", "/docs/nope"]] as const) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        await context.route("**/*", (route: Route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
        const page = await context.newPage();
        page.setDefaultTimeout(90_000);
        const errors: string[] = [];
        page.on("pageerror", (error: Error) => errors.push(`pageerror: ${error.message}`));
        // Every console error but the browser's own line for the 404 response itself (both get one).
        page.on("console", (message: { type(): string; text(): string }) => {
          if (message.type() === "error" && !/Failed to load resource: the server responded with a status of 404/.test(message.text())) errors.push(message.text());
        });
        await page.goto(origin);
        await page.waitForFunction(() => document.documentElement.dataset["hydrated"] === "yes", null, { timeout: 45_000 });
        await page.evaluate(() => { (window as { __clientNavigation?: boolean }).__clientNavigation = true; });
        await page.getByRole("link", { name, exact: true }).click();
        await page.waitForURL(origin + path);
        await page.locator("[data-fixture='missing']").first().waitFor();
        const seen: Omit<Seen, "errors"> = await page.evaluate(() => ({
          url: location.pathname,
          lang: document.documentElement.getAttribute("lang"),
          markers: [...new Set(Array.from(document.querySelectorAll<HTMLElement>("[data-fixture]"), (el) => el.dataset["fixture"] ?? ""))],
          sameDocument: (window as { __clientNavigation?: boolean }).__clientNavigation === true,
        }));
        out[path] = { ...seen, errors };
        await context.close();
      }
    } finally {
      await browser.close();
    }
    console.log(`${side} root not-found navigation`, JSON.stringify(out));
    return out;
  };
  const range = async (origin: string) => {
    const response = await fetch(`${origin}/banner.png`, { headers: { range: "bytes=0-3" } });
    return { status: response.status, contentRange: response.headers.get("content-range"), acceptRanges: response.headers.get("accept-ranges"), body: await response.text() };
  };
  try {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    checkDisk();
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    checkDisk();
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    checkDisk();
    run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
    const next = await withBuiltServer(dir, { framework: "next", exactNextNetwork: true }, async (origin: string) => ({
      navigation: await navigate(origin, "Next 16.2"),
      range: await range(origin),
    }));
    // These links match no page. Like Next, ask the server for the document rather than
    // guessing a client 404: a file, redirect or rewrite could answer the same address.
    for (const path of ["/nope", "/docs/nope"])
      assert.deepEqual(next.navigation[path], { url: path, lang: "fr", markers: ["root", "missing"], sameDocument: false, errors: [] }, `Next ${path}`);
    checkDisk();
    migrateFixture(dir);
    checkDisk();
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    const built = viteBuild(dir);
    assert.equal(built.status, 0, built.log);
    for (const [mode, framework] of [["built", "start"], ["vite dev", "dev"]] as const) {
      const ours = await withBuiltServer(dir, { framework }, async (origin: string) => ({
        navigation: await navigate(origin, mode),
        range: framework === "start" ? await range(origin) : null,
      }));
      for (const path of ["/nope", "/docs/nope"])
        assert.deepEqual(ours.navigation[path], next.navigation[path], `${mode} ${path}: as Next.js`);
      if (ours.range) console.log("Range on a public file, built:", JSON.stringify({ next: next.range, start: ours.range }));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The fixture: with the root layout computing <html lang>, the root route's beforeLoad calls loadDocumentAttributes()
// (no params) on every client navigation. A client <Link> to /item/1, to a page under a
// layout reading its own param (/groups/g1/expenses/e1), and to a catch-all under a layout (/docs/a/b): the page
// renders, inside the root layout with its computed lang, as on Next.js 16.2; ours as a client navigation, built and
// in vite dev, with no error screen and no console error.
test("a client link to a page with route params works when the root computes <html lang>, under nested layouts too, as on Next.js", options, async () => {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-root-params-"));
  const pkg = JSON.parse(manifest("root-params"));
  pkg.devDependencies = { ...pkg.devDependencies, playwright: "1.65.1" };
  const files: Record<string, string> = {
    "package.json": JSON.stringify(pkg),
    "app/layout.tsx": `import { Hydrated } from "./hydrated";
async function locale() { return "fr"; }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await locale()}>
      <body><p data-fixture="root">root</p><Hydrated />{children}</body>
    </html>
  );
}
`,
    "app/hydrated.tsx": `"use client";
import { useEffect } from "react";
export function Hydrated() { useEffect(() => { document.documentElement.dataset.hydrated = "yes"; }, []); return null; }
`,
    "app/page.tsx": `import Link from "next/link";
export default function Home() {
  return <nav><Link prefetch={false} href="/item/1">Item 1</Link><Link prefetch={false} href="/groups/g1/expenses/e1">Expense e1</Link><Link prefetch={false} href="/docs/a/b">Docs a/b</Link></nav>;
}
`,
    "app/item/[id]/page.tsx": `export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <p data-fixture={"item-" + id}>Item {id}</p>;
}
`,
    "app/groups/[groupId]/layout.tsx": `export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  return <section><p data-fixture={"group-" + groupId}>group {groupId}</p>{children}</section>;
}
`,
    "app/groups/[groupId]/expenses/[expenseId]/page.tsx": `export default async function Page({ params }: { params: Promise<{ groupId: string; expenseId: string }> }) {
  const { groupId, expenseId } = await params;
  return <p data-fixture={"expense-" + groupId + "-" + expenseId}>expense</p>;
}
`,
    "app/docs/layout.tsx": `export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <section><p data-fixture="docs-layout">docs</p>{children}</section>;
}
`,
    "app/docs/[...slug]/page.tsx": `export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <p data-fixture={"docs-" + slug.join("-")}>docs page</p>;
}
`,
  };
  const links: [string, string, string][] = [["Item 1", "/item/1", "item-1"], ["Expense e1", "/groups/g1/expenses/e1", "expense-g1-e1"], ["Docs a/b", "/docs/a/b", "docs-a-b"]];
  type Seen = { url: string; lang: string | null; markers: string[]; sameDocument: boolean; errors: string[] };
  type Route = { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> };
  const navigate = async (origin: string, side: string): Promise<Record<string, Seen>> => {
    const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
    const browser = await chromium.launch();
    const out: Record<string, Seen> = {};
    try {
      for (const [name, path, marker] of links) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        await context.route("**/*", (route: Route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
        const page = await context.newPage();
        page.setDefaultTimeout(90_000);
        const errors: string[] = [];
        page.on("pageerror", (error: Error) => errors.push(`pageerror: ${error.message}`));
        page.on("console", (message: { type(): string; text(): string }) => {
          if (message.type() === "error") errors.push(message.text());
        });
        await page.goto(origin);
        await page.waitForFunction(() => document.documentElement.dataset["hydrated"] === "yes", null, { timeout: 45_000 });
        await page.evaluate(() => { (window as { __clientNavigation?: boolean }).__clientNavigation = true; });
        await page.getByRole("link", { name, exact: true }).click();
        await page.waitForURL(origin + path);
        await page.locator(`[data-fixture='${marker}']`).first().waitFor();
        const seen: Omit<Seen, "errors"> = await page.evaluate(() => ({
          url: location.pathname,
          lang: document.documentElement.getAttribute("lang"),
          markers: [...new Set(Array.from(document.querySelectorAll<HTMLElement>("[data-fixture]"), (el) => el.dataset["fixture"] ?? ""))].sort(),
          sameDocument: (window as { __clientNavigation?: boolean }).__clientNavigation === true,
        }));
        out[path] = { ...seen, errors };
        await context.close();
      }
    } finally {
      await browser.close();
    }
    console.log(`${side} route-param navigation`, JSON.stringify(out));
    return out;
  };
  try {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
    const next = await withBuiltServer(dir, { framework: "next", exactNextNetwork: true }, async (origin: string) => navigate(origin, "Next 16.2"));
    const expected: Record<string, string[]> = {
      "/item/1": ["item-1", "root"],
      "/groups/g1/expenses/e1": ["expense-g1-e1", "group-g1", "root"],
      "/docs/a/b": ["docs-a-b", "docs-layout", "root"],
    };
    for (const [, path] of links)
      assert.deepEqual({ ...next[path], sameDocument: undefined }, { url: path, lang: "fr", markers: expected[path], sameDocument: undefined, errors: [] }, `Next ${path}`);
    migrateFixture(dir);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    const built = viteBuild(dir);
    assert.equal(built.status, 0, built.log);
    for (const [mode, framework] of [["built", "start"], ["vite dev", "dev"]] as const) {
      const ours = await withBuiltServer(dir, { framework }, async (origin: string) => navigate(origin, mode));
      for (const [, path] of links) {
        assert.deepEqual({ ...ours[path], sameDocument: undefined }, { ...next[path], sameDocument: undefined }, `${mode} ${path}: as Next.js`);
        assert.equal(ours[path]?.sameDocument, true, `${mode} ${path}: a client navigation`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The combined built fixture, Next beside it: a
// next.config.js that wraps its config with a CommonJS require()'d plugin, a proxy.ts that redirects anyone without a
// session away from /secret and /items/*, a root layout that computes <html lang>, and a <Link> to a [id] page.
// The protected URLs must redirect on every server (the auth gate is wired), and with a session the click must render the page by a
// client navigation with no error (the root's loadDocumentAttributes under a hinted page with params).
test("a require()-wrapped next.config, a proxy.ts auth redirect and a computed <html lang>: the gate holds and a <Link> to a [id] page renders, as on Next.js", options, async () => {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-auth-lang-"));
  const checkDisk = () => {
    if (process.platform !== "darwin") return;
    const disk = spawnSync("df", ["-g", dir], { encoding: "utf8" });
    assert.equal(disk.status, 0, disk.stderr);
    assert.ok(Number(disk.stdout.trim().split("\n").at(-1)?.trim().split(/\s+/)[3]) >= 22, "need 22 GiB free before install/build");
  };
  const pkg = JSON.parse(manifest("auth-lang"));
  // CommonJS, as these apps' next.config.js is.
  delete pkg.type;
  pkg.dependencies = { ...pkg.dependencies, next: "16.4.6", "@next/bundle-analyzer": "16.4.6" };
  pkg.devDependencies = { ...pkg.devDependencies, playwright: "1.65.1" };
  const files: Record<string, string> = {
    "package.json": JSON.stringify(pkg),
    "next.config.js": `const withBundleAnalyzer = require("@next/bundle-analyzer")({ enabled: false });
module.exports = withBundleAnalyzer({ reactStrictMode: true });
`,
    "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  if (!request.cookies.get("session")) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}
export const config = { matcher: ["/secret", "/items/:path*"] };
`,
    "app/layout.tsx": `import { Hydrated } from "./hydrated";
async function locale() { return "fr"; }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await locale()}>
      <body><p data-fixture="root">root</p><Hydrated />{children}</body>
    </html>
  );
}
`,
    "app/hydrated.tsx": `"use client";
import { useEffect } from "react";
export function Hydrated() { useEffect(() => { document.documentElement.dataset.hydrated = "yes"; }, []); return null; }
`,
    "app/page.tsx": `import Link from "next/link";
export default function Home() { return <nav><Link prefetch={false} href="/items/42">item 42</Link></nav>; }
`,
    "app/login/page.tsx": `export default function Login() { return <p data-fixture="login">login</p>; }
`,
    "app/secret/page.tsx": `export default function Secret() { return <p data-fixture="secret">protected page</p>; }
`,
    "app/items/[id]/page.tsx": `export default async function Item({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <p data-fixture="item">item {id}</p>;
}
`,
  };
  type Route = { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> };
  const gate = async (origin: string, side: string) => {
    const denied = [];
    for (const path of ["/secret", "/items/42"]) {
      const response = await fetch(`${origin}${path}`, { redirect: "manual" });
      await response.arrayBuffer();
      const location = response.headers.get("location");
      denied.push({ path, status: response.status, location: location && new URL(location, origin).pathname });
    }
    const response = await fetch(`${origin}/secret`, { redirect: "manual", headers: { cookie: "session=1" } });
    const allowed = { status: response.status, served: (await response.text()).includes('data-fixture="secret"') };
    const seen = { denied, allowed };
    console.log(`${side} require-wrapped proxy auth`, JSON.stringify(seen));
    return seen;
  };
  const navigate = async (origin: string, side: string) => {
    const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ serviceWorkers: "block" });
      await context.route("**/*", (route: Route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
      await context.addCookies([{ name: "session", value: "1", url: origin }]);
      const page = await context.newPage();
      page.setDefaultTimeout(90_000);
      const errors: string[] = [];
      page.on("pageerror", (error: Error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message: { type(): string; text(): string }) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await page.goto(origin);
      await page.waitForFunction(() => document.documentElement.dataset["hydrated"] === "yes", null, { timeout: 45_000 });
      await page.evaluate(() => { (window as { __clientNavigation?: boolean }).__clientNavigation = true; });
      await page.getByRole("link", { name: "item 42", exact: true }).click();
      await page.waitForURL(`${origin}/items/42`);
      await page.locator("[data-fixture='item']").first().waitFor();
      const seen = await page.evaluate(() => ({
        lang: document.documentElement.getAttribute("lang"),
        item: document.querySelector("[data-fixture='item']")?.textContent ?? null,
        sameDocument: (window as { __clientNavigation?: boolean }).__clientNavigation === true,
      }));
      await context.close();
      const out = { ...seen, errors };
      console.log(`${side} auth-lang navigation`, JSON.stringify(out));
      return out;
    } finally {
      await browser.close();
    }
  };
  try {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    checkDisk();
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    checkDisk();
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    checkDisk();
    run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
    const next = await withBuiltServer(dir, { framework: "next", exactNextNetwork: true }, async (origin: string) => ({
      gate: await gate(origin, "Next 16.4.6"),
      navigation: await navigate(origin, "Next 16.4.6"),
    }));
    assert.deepEqual(next.gate, {
      denied: ["/secret", "/items/42"].map(path => ({ path, status: 307, location: "/login" })),
      allowed: { status: 200, served: true },
    }, "Next: the gate");
    assert.deepEqual({ ...next.navigation, sameDocument: undefined }, { lang: "fr", item: "item 42", sameDocument: undefined, errors: [] }, "Next: the page");
    checkDisk();
    migrateFixture(dir);
    // The migration wired proxy.ts: the generated entry imports it (the gate isn't left to a flag).
    assert.ok(existsSync(join(dir, "src/start/proxy-pipeline.ts")), "proxy.ts is wired");
    checkDisk();
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    const built = viteBuild(dir);
    assert.equal(built.status, 0, built.log);
    for (const [mode, framework] of [["built", "start"], ["vite dev", "dev"]] as const) {
      const ours = await withBuiltServer(dir, { framework }, async (origin: string) => ({
        gate: await gate(origin, mode),
        navigation: await navigate(origin, mode),
      }));
      assert.deepEqual(ours.gate, next.gate, `${mode}: the gate, as on Next.js`);
      assert.deepEqual({ ...ours.navigation, sameDocument: undefined }, { ...next.navigation, sameDocument: undefined }, `${mode}: the page, as on Next.js`);
      assert.equal(ours.navigation.sameDocument, true, `${mode}: a client navigation`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// One migrated production app; use Start's actual separate RSC and SSR graphs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { STAND_IN_FILES } from "../../stand-ins.generated.ts";
import { infrastructure, runtimeExports, scenarios, serverHooks } from "../stand-in-inventory.ts";
import { buildMigrated, migrateFixture, request, run, withBuiltServer } from "./built-fixture.mjs";
import { strictReport, strictTypecheck } from "./strict-typecheck.mjs";

const startedAt = performance.now();
const browserAudit = process.argv.includes("--browser");
const desktopChrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const evidence = process.env.STAND_IN_EVIDENCE;
function saveEvidence(name, text) {
  if (!evidence) return;
  mkdirSync(evidence, { recursive: true });
  writeFileSync(join(evidence, name), text);
}
const dir = mkdtempSync(join(tmpdir(), "next-to-start-stand-ins-"));
const write = (path, contents) => {
  const target = join(dir, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
};
const locale = "/en";
const routeCookieLines = [
  "login=; Path=/; Max-Age=0", "default-scope=; Max-Age=0", "theme=raw; Path=/",
  "repeat=one; Path=/", "repeat=two; Path=/", "repeat=one; Path=/",
];
const writeApp = (path, contents) => write(`app/[locale]/${path}`, contents.replace(
  /(?:\.\.\/)+src\/start/g, reference => `../${reference}`,
));
const shared = `
import dynamic from "../../src/start/next/dynamic";
import Link from "../../src/start/next/link";
import Image, { getImageProps } from "next/image";
import Script from "../../src/start/next/script";
import Form from "../../src/start/next/form";
import ErrorPage from "../../src/start/next/error";
import font, { localFamily, fontParts, nextFont, localFont } from "../../src/start/next/font";
import { GeistSans, GeistMono } from "../../src/start/geist/font";
const Lazy = dynamic(() => import("./lazy"));
const opts = { src: "./fixture.woff2" };
export function Examples() {
  return <main>
    <Link href={{ pathname: "/", query: { audited: "yes" } }}>fixture link</Link>
    <Image src="/fixture.svg" alt="fixture image" width={30} height={20} />
    <img {...getImageProps({ src: "/props.svg", alt: "fixture props", width: 40, height: 20 }).props} />
    <Script id="fixture-script" src="/not-fetched.js" />
    <Form action="/server"><button>fixture form</button></Form>
    <ErrorPage statusCode={418} title="fixture error" />
    <p data-fonts={[font(opts).className, localFont(opts).className, nextFont("Example").className,
      localFamily(opts), fontParts("Example").className, GeistSans.className, GeistMono.className].join("|")}>fixture fonts</p>
    <Lazy />
  </main>;
}`;
const server = `
import * as React from "react";
import { Examples } from "../examples/shared";
import { Inter } from "next/font/google";
import Local from "next/font/local";
import { locale } from "next/root-params";
import { headers, cookies } from "../../src/start/next/headers";
import * as cache from "../../src/start/next/cache";
import * as meta from "../../src/start/metadata";
import * as compat from "../../src/start/next/server";
const inter = Inter({ subsets: ["latin"] });
const local = Local({ src: "./fixture.woff2" });
const memo = cache.unstable_cache(async () => "fixture cache");
export const metadata = { title: "fixture page metadata" };
export default async function Page() {
  if (typeof React.useState === "function") throw new Error("expected react-server React");
  const header = (await headers()).get("x-fixture-probe");
  const cookie = (await cookies()).get("fixture")?.value;
  // Tag/refresh mutators are used in actions in Next, not in the render phase.
  cache.unstable_noStore(); cache.noStore();
  cache.cacheLife("default"); cache.unstable_cacheLife("default");
  cache.cacheTag("fixture"); cache.unstable_cacheTag("fixture");
  const metadata = meta.metadataToHead({ title: "fixture title" });
  const mobile = meta.metadataToHead(meta.fileManifest(undefined, "/manifest.webmanifest", "/gallery"), {
    themeColor: [{ media: "screen", color: "ivory" }, { media: "print", color: "navy" }],
  });
  const colors = meta.documentThemeColors([{ loaderData: { head: mobile } }]);
  if (mobile.links[0]?.["href"] !== "/gallery/manifest.webmanifest" ||
      colors.map(item => item.color).join(",") !== "ivory,navy") throw new Error("lost mobile document metadata");
  const head = meta.routeHead(meta.metadataToHead({ title: "fixture head" }), { matches: [], match: { id: "/server" } });
  const robots = meta.robotsToText({ rules: { userAgent: "*", allow: "/" } });
  const sitemap = meta.sitemapToXml([{ url: "https://fixture.invalid/" }]);
  const req = compat.toNextRequest(new Request("https://fixture.invalid/", { headers: { cookie: "fixture=yes" } }));
  const nextReq = new compat.NextRequest("https://fixture.invalid/fixture");
  const event = new compat.NextFetchEvent(nextReq);
  compat.after(() => undefined);
  const next = compat.NextResponse.next({ request: { headers: new Headers({ "x-fixture": "forwarded" }) } });
  const rewrite = compat.NextResponse.rewrite(new URL("https://fixture.invalid/rewritten"));
  const cookieText = compat.serializeCookie({ name: "audit", value: "yes" });
  const response = await compat.appRouteResponse(() => compat.NextResponse.json({ body: "fixture response" }));
  return <>
    <p>{header}::{cookie}</p>
    <p>{await memo()}</p>
    <p className={inter.className + " " + local.className}>fixture inter and local</p>
    <p>root locale {await locale()}</p>
    <p>{metadata.meta?.length}::{head.meta?.length}::{meta.DEFAULT_VIEWPORT.name}</p>
    <pre>{robots}</pre><pre>{sitemap}</pre>
    <p>{req.cookies.get("fixture")?.value}::{(await response.json()).body}</p>
    <p>{event.sourcePage}::{String(compat.userAgent(req).isBot)}::{String(cache.wasRevalidated())}</p>
    <p>{nextReq.nextUrl.pathname}::{String(compat.isNextResponseNext(next))}::{compat.nextRequestHeaders.get(next)?.get("x-fixture")}::{compat.rewriteOf(rewrite)}::{cookieText}</p>
    <Examples />
  </>;
}`;
const client = `
"use client";
import dynamic from "../../../src/start/next/dynamic";
import * as nav from "../../../src/start/next/navigation";
import { useReportWebVitals } from "../../../src/start/next/web-vitals";
import { formatUrl } from "../../../src/start/next/link";
import { Examples } from "../../examples/shared";
// Importing request APIs through a shared dependency must build. Deliberately
// invoke them only in the negative browser probe below.
import { headers, cookies } from "../../../src/start/next/headers";
const ClientOnly = dynamic(() => import("../../examples/lazy"), {
  ssr: false, loading: () => <p>fixture browser-only fallback</p>
});
export default function Page() {
  useReportWebVitals(() => {});
  nav.useServerInsertedHTML(() => null);
  const router = nav.useRouter();
  const params = nav.useParams();
  const path = nav.usePathname();
  const search = nav.useSearchParams();
  if (!(search instanceof nav.ReadonlyURLSearchParams)) throw new Error("search params shim is missing");
  const segments = nav.useSelectedLayoutSegments();
  const segment = nav.useSelectedLayoutSegment();
  return <>
    <p>{path}::{params.slug}::{search.get("search")}::{typeof router.push}</p>
    <p>{segments.join(",")}::{segment ?? "no segment"}</p>
    <p>{formatUrl({ pathname: "/server", hash: "format-url" })}</p>
    <button id="request-boundary" onClick={async event => {
      const button = event.currentTarget;
      let denied = 0;
      for (const read of [headers, cookies]) {
        try { await read(); } catch (error) {
          if (error instanceof Error && error.message.includes("only be called on the server")) denied++;
        }
      }
      button.textContent = String(denied);
    }}>check request boundary</button>
    <Examples /><ClientOnly />
  </>;
}`;

const importPaths = [
  ...Object.entries(infrastructure).filter(([, [kind]]) => kind === "rsc").map(([file]) => file),
  ...Object.values(scenarios).flatMap(group => Object.keys(group)),
];
const nodeOnlyPaths = Object.entries(infrastructure)
  .filter(([, [kind]]) => kind === "config" || kind === "nitro")
  .map(([file]) => file);
function auditNodeTools() {
  // These helpers run in Vite config or Nitro bootstrap, not bundled into RSC.
  // Verify their native imports under the export condition without forcing
  // Node-only dependencies, such as Vite itself, into the RSC app graph.
  run(dir, process.execPath, ["--conditions=react-server", "--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import * as React from "react";
    await import("vite");
    assert.notEqual(typeof React.useState, "function");
    for (const name of ["window", "document"]) Object.defineProperty(globalThis, name, {
      configurable: true, get() { throw new Error("Node tooling import read " + name); },
    });
    for (const [file, exports] of ${JSON.stringify(nodeOnlyPaths.map(file => [file, runtimeExports(file)]))}) {
      const module = await import("./src/start/" + file);
      for (const exported of exports) assert.ok(exported in module, file + ": " + exported);
    }
  `]);
}
const imports = `
import * as React from "react";
const audit = [
  ${importPaths.map(file => `[${JSON.stringify(file)}, ${JSON.stringify(runtimeExports(file))}, () => import(${JSON.stringify("../../src/start/" + file)})]`).join(",\n  ")}
];
export default async function Page() {
  if (typeof React.useState === "function") throw new Error("expected react-server React");
  const loaded = [];
  const globals = ["window", "document"];
  const original = globals.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  try {
    for (const name of globals) Object.defineProperty(globalThis, name, {
      configurable: true, get() { throw new Error("RSC import read " + name); },
    });
    for (const [name, exports, load] of audit) {
      try {
        const module = await load();
        for (const exported of exports) {
          if (!(exported in module)) throw new Error("Missing runtime export " + exported);
        }
      } catch (error) {
        throw new Error("RSC import failed: " + name, { cause: error });
      }
      loaded.push(<li key={name}>{name}</li>);
    }
  } finally {
    for (const [index, name] of globals.entries()) {
      if (original[index]) Object.defineProperty(globalThis, name, original[index]);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
  return <ul>{loaded}</ul>;
}`;

const navigation = {
  redirect: ["redirect('/en/destination')", 307, "/en/destination"],
  permanentRedirect: ["permanentRedirect('/en/destination')", 308, "/en/destination"],
  notFound: ["notFound()", 404, undefined],
  unstable_rethrow: ["try { notFound(); } catch (error) { unstable_rethrow(error); }", 404, undefined],
};
const forbidden = [...serverHooks, "useServerInsertedHTML"];
const clientOnlyCalls = [...forbidden, "useReportWebVitals"];

function writeForbidden(compat) {
  if (!compat) {
    write("app/forbidden/page.tsx", `
      import { ${forbidden.join(", ")} } from "next/navigation";
      export default function Page() {
        ${forbidden.map(hook => `${hook}(${hook === "useServerInsertedHTML" ? "() => null" : ""});`).join("\n")}
        return <p>unreachable</p>;
      }`);
    return;
  }
  for (const hook of clientOnlyCalls) {
    const module = hook === "useReportWebVitals" ? "web-vitals" : "navigation";
    writeApp(`forbidden/${hook.toLowerCase()}/page.tsx`, `
      import { ${hook} } from "next/${module}";
      export default function Page() { ${hook}(${hook === "useReportWebVitals" || hook === "useServerInsertedHTML" ? "() => null" : ""}); return <p>unexpected hook continuation</p>; }`);
  }
}

function assertNextDiagnostics() {
  const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], {
    cwd: dir, encoding: "utf8", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  const output = build.stdout + build.stderr;
  assert.ok(build.status > 0, output);
  for (const hook of forbidden) {
    assert.ok(output.includes(`depends on \`${hook}\` into a React Server Component`), `Next compile diagnostic for ${hook}:\n${output}`);
  }
  console.log(`Next 16.2.0 rejected ${forbidden.length} RSC hook imports before boot`);
  for (const file of ["app/forbidden", ".next", "tsconfig.json", "next-env.d.ts"]) rmSync(join(dir, file), { recursive: true, force: true });
}

const controls = Object.keys(navigation).map(name => [name, name.toLowerCase().replaceAll("_", "-")]);
const controlBody = (name, module) => `
  import { RedirectType, redirect, permanentRedirect, notFound, unstable_rethrow } from ${JSON.stringify(module)};
  export default function Page() { ${navigation[name][0]}; return <p>unexpected terminal continuation</p>; }
`;
const guardMarkers = {
  serverChild: "AUDIT_WRAPPED_SERVER_CHILD",
  clientChild: "AUDIT_WRAPPED_CLIENT_CHILD",
  sibling: "AUDIT_LATER_SIBLING",
};
const destination = `export default function Destination() { return <p>fixture redirect destination</p>; }`;

function writeBrowserNavigation(writer, prefix) {
  writer("launcher/page.tsx", `
    "use client";
    import Link from "next/link";
    export default function Launcher() {
      return <main>
        <p>fixture launcher</p>
        ${controls.map(([name, slug]) => `<Link prefetch={false} href="${prefix}/client-control/${slug}">${name} link</Link>`).join("\n")}
        <Link prefetch={false} href="${prefix}/render-redirect">state link</Link>
        <Link prefetch={false} href="${prefix}/loop-self">self loop</Link>
        <Link prefetch={false} href="${prefix}/loop-a">mutual loop</Link>
        <Link prefetch={false} href="${prefix}/loop-effect-a">effect loop</Link>
      </main>;
    }`);
  for (const [from, to] of [["self", "self"], ["a", "b"], ["b", "a"]]) {
    writer(`loop-${from}/page.tsx`, `
      "use client";
      import { redirect } from "next/navigation";
      export default function Page() {
        if (typeof window !== "undefined") redirect("${prefix}/loop-${to}");
        return null;
      }`);
  }
  for (const [from, to] of [["a", "b"], ["b", "a"]]) {
    writer(`loop-effect-${from}/page.tsx`, `
      "use client";
      import { useEffect, useState } from "react";
      import { redirect } from "next/navigation";
      export default function Page() {
        const [leaving, setLeaving] = useState(false);
        // A bare effect update can flush before the browser paints. Leave a
        // real frame for the old onRendered reset to observe.
        useEffect(() => {
          let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => setLeaving(true));
          });
          return () => cancelAnimationFrame(frame);
        }, []);
        if (leaving) redirect("${prefix}/loop-effect-${to}");
        return <p>normal frame on effect loop ${from}</p>;
      }`);
  }
  for (const [from, to] of [["first", "second"], ["second", "first"]]) {
    writer(`deliberate-${from}/page.tsx`, `
      "use client";
      import { useEffect, useState } from "react";
      import { redirect } from "next/navigation";
      export default function Page() {
        const [ready, setReady] = useState(false);
        const [leaving, setLeaving] = useState(false);
        useEffect(() => setReady(true), []);
        if (leaving) redirect("${prefix}/deliberate-${to}");
        return <button disabled={!ready} onClick={() => setLeaving(true)}>leave ${from}</button>;
      }`);
  }
  writer("render-redirect/page.tsx", `
    import { Suspense } from "react";
    import RenderRedirect from "./render-redirect";
    export default function Page() { return <Suspense><RenderRedirect /></Suspense>; }`);
  writer("render-redirect/render-redirect.tsx", `
    "use client";
    import { useState } from "react";
    import { notFound, redirect, permanentRedirect, RedirectType, unstable_rethrow, useSearchParams } from "next/navigation";
    export default function Page() {
      const [kind, setKind] = useState("");
      const url = useSearchParams().get("target") ?? "/en/destination";
      if (kind === "replace") redirect(url);
      if (kind === "permanent") permanentRedirect(url);
      if (kind === "push") redirect(url, RedirectType.push);
      if (kind === "notFound") notFound();
      if (kind === "unstable_rethrow") try { notFound(); } catch (error) { unstable_rethrow(error); }
      return <main>
        <p>fixture render state</p>
        <button onClick={() => setKind("replace")}>replace from render</button>
        <button onClick={() => setKind("permanent")}>permanent from render</button>
        <button onClick={() => setKind("push")}>push from render</button>
        <button onClick={() => setKind("notFound")}>notFound from render</button>
        <button onClick={() => setKind("unstable_rethrow")}>unstable_rethrow from render</button>
      </main>;
    }`);
  writer("client-control/redirect/error.tsx", `
    "use client";
    export default function Failed() { return <p>fixture user error boundary</p>; }`);
  for (const [name, slug] of controls.filter(([name]) => navigation[name][2])) {
    writer(`hydrate-control/${slug}/page.tsx`, `
      "use client";
      import { ${name} } from "next/navigation";
      export default function Page() {
        if (typeof window !== "undefined") ${navigation[name][0]};
        return null;
      }`);
  }
}

/**
 * error.tsx in each shape Next.js apps write it: no props, { error }, { error, reset } and { unstable_retry }.
 * Each page fails until its shape is healed (POST heal), so a browser can check that reset and
 * unstable_retry render the page again. The migrated app must typecheck each (an error.tsx with no props
 * failed the app's tsc: TS2559) and render each.
 */
const errorShapes = {
  none: `export default function Failed() { return <p>fixture error shape none</p>; }`,
  error: `export default function Failed({ error }: { error: Error & { digest?: string } }) { return <p>fixture error shape error {error instanceof Error ? "with error" : "no error"}</p>; }`,
  reset: `export default function Failed({ error, reset }: { error: Error; reset: () => void }) { return <p>fixture error shape reset {error instanceof Error ? "with error" : "no error"} <button onClick={reset}>reset error shape</button></p>; }`,
  retry: `export default function Failed({ unstable_retry }: { unstable_retry: () => void }) { return <p>fixture error shape retry <button onClick={unstable_retry}>retry error shape</button></p>; }`,
};

function writeErrorShapes(writer) {
  writer("error-shape/heal/route.ts", `
    export async function POST(request: Request) {
      const shape = new URL(request.url).searchParams.get("shape") ?? "";
      const healed: Set<string> = ((globalThis as { __errorShapesHealed?: Set<string> }).__errorShapesHealed ??= new Set());
      healed.add(shape);
      return Response.json({ healed: [...healed] });
    }`);
  for (const [shape, component] of Object.entries(errorShapes)) {
    writer(`error-shape/${shape}/error.tsx`, `"use client";\n${component}`);
    writer(`error-shape/${shape}/page.tsx`, `
      export const dynamic = "force-dynamic";
      export default async function Page() {
        const healed = (globalThis as { __errorShapesHealed?: Set<string> }).__errorShapesHealed;
        if (!healed?.has(${JSON.stringify(shape)})) throw new Error("fixture error shape failure");
        return <p>fixture error shape healed</p>;
      }`);
  }
}

/**
 * In a browser: each shape renders, and after the page is healed, clicking reset or unstable_retry runs
 * without a page error. What each then shows is recorded: reset re-renders the boundary (Next.js's
 * reset() doesn't refetch server data), unstable_retry reloads the route's data and shows the page.
 */
async function errorShapesBrowser(origin, prefix) {
  const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const out = {};
    for (const shape of Object.keys(errorShapes)) {
      await page.goto(`${origin}${prefix}/error-shape/${shape}`);
      await page.getByText(`fixture error shape ${shape}`).waitFor();
      const button = { reset: "reset error shape", retry: "retry error shape" }[shape];
      if (!button) { out[shape] = "rendered"; continue; }
      await page.evaluate(async (url) => { await fetch(url, { method: "POST" }); }, `${prefix}/error-shape/heal?shape=${shape}`);
      await page.getByRole("button", { name: button }).click();
      await page.waitForTimeout(3000);
      const healed = await page.getByText("fixture error shape healed").count();
      out[shape] = healed ? "rendered, then the page" : "rendered, then the error again";
    }
    out.pageErrors = errors;
    return out;
  } finally {
    await browser.close();
  }
}

/**
 * Route ids a not-found targets, in the spellings the plan and the router generator must agree on: a group
 * around a layout (/route-ids/_group), a catch-all page (/route-ids/files/$) and a nested index
 * (/route-ids/nested), under a layout whose not-found.tsx makes the target a route of its own, not the root.
 * The registered-router typecheck fails on an id the generated tree spells otherwise. (A [.]-escaped folder
 * isn't written as a route: the migration skips and flags a segment TanStack can't spell back.)
 */
function writeRouteIdShapes(writer) {
  const guard = `import { notFound } from "next/navigation";\n`;
  const guarded = (name) => `${guard}export default async function ${name}({ children }: { children: React.ReactNode }) {\n  if (await Promise.resolve(false)) notFound();\n  return <div>{children}</div>;\n}`;
  const missingPage = (name) => `${guard}export default async function ${name}() {\n  if (await Promise.resolve(false)) notFound();\n  return <p>route id shape</p>;\n}`;
  writer("route-ids/layout.tsx", `export default function Ids({ children }: { children: React.ReactNode }) { return <section>{children}</section>; }`);
  writer("route-ids/not-found.tsx", `export default function Missing() { return <p>route id shape missing</p>; }`);
  writer("route-ids/(group)/layout.tsx", guarded("Grouped"));
  writer("route-ids/(group)/in-group/page.tsx", missingPage("InGroup"));
  writer("route-ids/files/[...rest]/page.tsx", missingPage("Rest"));
  writer("route-ids/nested/layout.tsx", guarded("Nested"));
  writer("route-ids/nested/page.tsx", missingPage("NestedIndex"));
  writer("route-ids/nested/deeper/page.tsx", missingPage("Deeper"));
}

/**
 * A "use server" module whose actions return what Start's serializability check rejects and Next.js doesn't
 * check: a value with an unknown in it (the fixture's AI SDK UIMessage, whose metadata is unknown), and a
 * Promise of one. The migrated module (its server function wrappers) must typecheck.
 */
const actionTypesModule = "action-types/actions.ts";
function writeActionTypes(writer) {
  writer(actionTypesModule, `"use server";
export interface Message { id: string; metadata: unknown; parts: { type: string; data?: unknown }[] }
export async function loadMessages(chatId: string): Promise<Message[]> {
  return [{ id: chatId, metadata: { at: 1 }, parts: [{ type: "text" }] }];
}
export async function loadChat(id: string, withMessages: boolean): Promise<{ id: string; messages: Message[] } | null> {
  return withMessages ? { id, messages: await loadMessages(id) } : null;
}
`);
  writer("action-types/page.tsx", `import { Load } from "./load";
export default function Page() { return <Load />; }`);
  writer("action-types/load.tsx", `"use client";
import { useState } from "react";
import { loadChat, loadMessages, type Message } from "./actions";
export function Load() {
  const [messages, setMessages] = useState<Message[]>([]);
  return <button onClick={async () => { setMessages(await loadMessages("c")); await loadChat("c", true); }}>load {messages.length}</button>;
}`);
}

function writeClientControl(writer, name, slug, module) {
  const route = `client-control/${slug}`;
  writer(`${route}/guard.tsx`, `
    "use client";
    import type { ReactNode } from "react";
    import { RedirectType, redirect, permanentRedirect, notFound, unstable_rethrow } from ${JSON.stringify(module)};
    export default function Guard({children}: {children: ReactNode}) {
      ${navigation[name][0]};
      return <section><p>${guardMarkers.clientChild}</p>{children}</section>;
    }`);
  writer(`${route}/page.tsx`, `
    import Guard from "./guard";
    export default function Page() {
      return <main><Guard><p>${guardMarkers.serverChild}</p></Guard><p>${guardMarkers.sibling}</p></main>;
    }`);
  writer(`late-control/${slug}/page.tsx`, `
    import { Suspense } from "react";
    import Guard from "../../${route}/guard";
    export const dynamic = "force-dynamic";
    async function LateGuard() {
      await new Promise(resolve => setTimeout(resolve, 350));
      return <Guard><p>${guardMarkers.serverChild}</p></Guard>;
    }
    export default function Page() {
      return <Suspense fallback={<p>fixture early shell</p>}><LateGuard /></Suspense>;
    }`);
}

async function lateControls(origin, prefix, side) {
  const rows = [];
  for (const [name, slug] of controls) {
    const result = await request(origin, `${prefix}/late-control/${slug}`, {
      headers: { "user-agent": "Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36" },
    });
    saveEvidence(`${side}-late-${slug}.html`, result.body);
    const shellChunk = result.chunks.findIndex(({ text }) => text.includes("<p>fixture early shell</p>"));
    const redirect = navigation[name][1] !== 404;
    const refresh = result.body.match(/<meta\b[^>]*http-equiv="refresh"[^>]*>/i)?.[0];
    const noindex = /<meta\b[^>]*name="robots"[^>]*content="noindex"/i.test(result.body);
    const row = { name, status: result.status, shellChunk, first: result.first, end: result.end, refresh, noindex };
    rows.push(row);
    assert.equal(result.status, 200, `${side} late ${name}`);
    assert.ok(shellChunk >= 0 && shellChunk < result.chunks.length - 1, JSON.stringify(row));
    assert.ok(result.end - result.chunks[shellChunk].at >= 150, `${side} sent the shell late: ${JSON.stringify(row)}`);
    if (redirect) assert.match(refresh ?? "", new RegExp(`content="${name === "redirect" ? 1 : 0};url=/en/destination"`, "i"));
    else assert.ok(noindex, `${side} late ${name}: no noindex meta`);
  }
  saveEvidence(`${side}-late.json`, JSON.stringify(rows, null, 2) + "\n");
  return rows;
}

function crawlerControls(origin, prefix, side) {
  return Object.fromEntries(controls.map(([name, slug]) => {
    const result = spawnSync("curl", [
      "--silent", "--show-error", "--max-time", "15", "--dump-header", "-", "--user-agent", "Twitterbot/1.0",
      `${origin}${prefix}/client-control/${slug}`,
    ], { encoding: "utf8" });
    assert.equal(result.status, 0, result.error ?? result.stderr);
    const separator = result.stdout.indexOf("\r\n\r\n");
    assert.notEqual(separator, -1);
    const headers = result.stdout.slice(0, separator);
    const html = result.stdout.slice(separator + 4);
    saveEvidence(`${side}-${slug}-crawler.headers`, headers + "\n");
    saveEvidence(`${side}-${slug}-crawler.html`, html);
    const markers = Object.fromEntries(Object.entries(guardMarkers).map(([key, marker]) => [
      key, { raw: html.includes(marker), markup: html.includes(`<p>${marker}</p>`) },
    ]));
    const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? "";
    const bodyText = body.replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<!--[\s\S]*?-->|<[^>]*>/g, "").trim();
    return [name, {
      status: Number(headers.split(" ")[1]),
      location: headers.match(/^location:\s*(.+)$/im)?.[1],
      refresh: headers.match(/^refresh:\s*(.+)$/im)?.[1] ?? html.match(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh\b[^>]*>/i)?.[0],
      noindex: /^x-robots-tag:[^\r\n]*\bnoindex\b/im.test(headers) ||
        /<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["'][^"']*\bnoindex\b)[^>]*>/i.test(html),
      bodyText,
      markers,
    }];
  }));
}

async function browserControls(origin, prefix, side) {
  const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch();
  try {
    const results = {};
    if (side === "start") {
      const page = await browser.newPage();
      try {
        await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.goto(`${origin}${prefix}/client/example?search=value`);
        await page.locator("text=fixture browser-only fallback").waitFor({ state: "hidden" });
        const button = page.locator("#request-boundary");
        await button.click();
        await page.waitForFunction(() => document.querySelector("#request-boundary")?.textContent === "2");
      } finally {
        await page.close();
      }
    }
    for (const [name, slug] of controls) {
      const page = await browser.newPage();
      try {
        await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        const errorFrames = await watchErrorFrames(page);
        const errors = [];
        const documents = [];
        page.on("pageerror", error => errors.push(error.message));
        page.on("response", response => {
          if (response.request().isNavigationRequest()) {
            documents.push({ url: new URL(response.url()).pathname, status: response.status(), location: response.headers().location });
          }
        });
        const from = performance.now();
        const result = await page.goto(`${origin}${prefix}/client-control/${slug}`, { waitUntil: "commit" });
        const commitMs = Math.round(performance.now() - from);
        const redirect = name === "redirect" || name === "permanentRedirect";
        let terminalMs = null;
        try {
          await waitForVisibleText(page, redirect ? "fixture redirect destination" : "fixture not found");
          terminalMs = Math.round(performance.now() - from);
        } catch (error) {
          if (error.name !== "TimeoutError") throw error;
        }
        const outcome = {
          status: result?.status(),
          commitMs,
          terminalMs,
          observedMs: Math.round(performance.now() - from),
          url: new URL(page.url()).pathname,
          visibleText: await page.locator("body").innerText(),
          errors,
          documents,
          errorFrames: errorFrames(),
        };
        saveEvidence(`${side}-${slug}-browser.json`, JSON.stringify(outcome, null, 2) + "\n");
        saveEvidence(`${side}-${slug}-browser.html`, await page.content());
        results[name] = outcome;
      } finally {
        await page.close();
      }
    }
    for (const [name, slug] of controls.filter(([name]) => navigation[name][2])) {
      for (const kind of ["hydrate", "late"]) {
        // Late redirects must still work when meta refresh is the only signal.
        const page = await browser.newPage({ javaScriptEnabled: kind !== "late", userAgent: desktopChrome });
        try {
          await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
          const errorFrames = await watchErrorFrames(page);
          const from = performance.now();
          const response = await page.goto(`${origin}${prefix}/${kind}-control/${slug}`, { waitUntil: "commit" });
          assert.equal(response?.status(), 200, `${side} ${kind} ${name} initial status`);
          await page.getByText("fixture redirect destination", { exact: true }).waitFor({ timeout: 5000 });
          const row = { status: response.status(), url: new URL(page.url()).pathname, terminalMs: Math.round(performance.now() - from), errorFrames: errorFrames() };
          saveEvidence(`${side}-${kind}-${slug}-browser.json`, JSON.stringify(row, null, 2) + "\n");
          console.log(`${side} ${kind} ${name}`, JSON.stringify(row));
          assert.equal(row.url, "/en/destination");
          assert.ok(row.errorFrames <= 2);
        } finally {
          await page.close();
        }
      }
    }
    return results;
  } finally {
    await browser.close();
  }
}

async function watchErrorFrames(page) {
  let frames = 0;
  await page.exposeBinding("auditErrorFrame", () => { frames++; });
  await page.addInitScript(() => {
    const tick = () => {
      if (/Something went wrong|fixture user error boundary/.test(document.body?.innerText ?? "")) void window.auditErrorFrame();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return () => frames;
}

// Locator retries can step from ~300 ms to ~800 ms while waiting for a
// Suspense fallback to be replaced. Sample actual paint opportunities here.
function waitForVisibleText(page, text) {
  return page.waitForFunction(text => [...document.querySelectorAll("p")].some(node =>
    node.textContent === text && node.getClientRects().length > 0), text, { timeout: 5000 });
}

async function rootNotFoundBrowser() {
  const rootDir = mkdtempSync(join(tmpdir(), "next-to-start-root-not-found-"));
  const writeRoot = (path, contents) => {
    const full = join(rootDir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, contents);
  };
  try {
    writeRoot("package.json", JSON.stringify({
      name: "root-not-found", private: true,
      dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
    }));
    writeRoot("app/layout.tsx", `export default function Layout({ children }) { return <html><body>{children}</body></html>; }`);
    writeRoot("app/not-found.tsx", `export default function Missing() { return <p>root not-found fixture</p>; }`);
    writeRoot("app/page.tsx", `"use client"; import Link from "next/link"; export default function Page() {
      return <Link prefetch={false} href="/missing">open root not-found</Link>; }`);
    writeRoot("app/missing/page.tsx", `"use client"; import { notFound } from "next/navigation";
      export default function Page() { notFound(); }`);
    buildMigrated(rootDir);
    const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
    await withBuiltServer(rootDir, { framework: "start" }, async origin => {
      const browser = await chromium.launch();
      try {
        for (const mode of ["direct", "link"]) {
          const page = await browser.newPage({ userAgent: desktopChrome, serviceWorkers: "block" });
          try {
            await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
            const frames = await watchErrorFrames(page);
            if (mode === "link") await page.goto(origin);
            const launch = performance.now();
            if (mode === "direct") {
              assert.equal((await page.goto(`${origin}/missing`, { waitUntil: "commit" })).status(), 404);
            } else {
              await page.getByRole("link", { name: "open root not-found" }).click();
            }
            await waitForVisibleText(page, "root not-found fixture");
            const ms = Math.round(performance.now() - launch);
            assert.equal(frames(), 0, `${mode} flashed error UI`);
            assert.ok(ms <= 250, `${mode} root not-found took ${ms} ms`);
            saveEvidence(`start-root-not-found-${mode}.json`, JSON.stringify({ ms, frames: frames() }, null, 2) + "\n");
          } finally {
            await page.close();
          }
        }
      } finally {
        await browser.close();
      }
    });
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
}

async function browserNavigations(origin, prefix, side) {
  const external = createServer((_req, res) => {
    res.setHeader("content-type", "text/html");
    res.end("<p>fixture external destination</p>");
  });
  external.listen(0, "127.0.0.1");
  await once(external, "listening");
  const foreign = `http://127.0.0.1:${external.address().port}`;
  const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch();
  const cases = [
    ...controls.map(([name]) => ({ id: `link-${name}`, link: `${name} link`, missing: navigation[name][1] === 404 })),
    ...["replace", "permanent", "push"].map(kind => ({ id: `state-${kind}`, kind })),
    ...["notFound", "unstable_rethrow"].map(kind => ({ id: `state-${kind}`, kind, missing: true })),
    ...["replace", "permanent", "push"].map(kind => ({ id: `external-${kind}`, kind, foreign: true })),
  ];
  const results = {};
  try {
    for (const scenario of cases) {
      const page = await browser.newPage();
      try {
        await page.route("**/*", route => [origin, foreign].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
        const errorFrames = await watchErrorFrames(page);
        const documents = [];
        page.on("response", response => {
          if (response.request().isNavigationRequest()) documents.push([response.url(), response.status()]);
        });
        await page.goto(`${origin}${prefix}/launcher`);
        const statePath = `${prefix}/render-redirect`;
        if (scenario.kind) {
          const search = scenario.foreign ? `?target=${encodeURIComponent(foreign + "/external")}` : "";
          // Navigate from launcher so replace vs push can be tested by pressing Back.
          if (search) await page.goto(`${origin}${statePath}${search}`);
          else await page.getByText("state link", { exact: true }).click();
          await page.getByText("fixture render state", { exact: true }).waitFor();
        }
        const before = await page.evaluate(() => history.length);
        const from = performance.now();
        const control = scenario.link ?? `${scenario.kind} from render`;
        await page.getByText(control, { exact: true }).click();
        const target = scenario.missing ? "fixture not found" : scenario.foreign ? "fixture external destination" : "fixture redirect destination";
        let terminalMs = null;
        try {
          await waitForVisibleText(page, target);
          terminalMs = Math.round(performance.now() - from);
        } catch (error) {
          if (error.name !== "TimeoutError") throw error;
        }
        const result = {
          url: page.url(), terminalMs, errorFrames: errorFrames(),
          text: await page.locator("body").innerText(),
          historyDelta: await page.evaluate(() => history.length) - before,
          documents,
        };
        if (terminalMs !== null && !scenario.missing) {
          await page.goBack({ waitUntil: "commit" });
          const backPath = scenario.kind === "push" ? statePath : `${prefix}/launcher`;
          const backMarker = scenario.kind === "push" ? "fixture render state" : "fixture launcher";
          await page.getByText(backMarker, { exact: true }).waitFor({ timeout: 5000 });
          result.back = new URL(page.url()).pathname;
          assert.equal(result.back, backPath, `${side} ${scenario.id} Back`);
        }
        results[scenario.id] = result;
        saveEvidence(`${side}-${scenario.id}.json`, JSON.stringify(result, null, 2) + "\n");
        assert.notEqual(terminalMs, null, `${side} ${scenario.id}`);
        assert.ok(result.errorFrames <= 2, `${side} ${scenario.id}: ${result.errorFrames} error frames`);
        if (scenario.foreign) assert.equal(result.url, `${foreign}/external`);
        else if (!scenario.missing) assert.equal(new URL(result.url).pathname, "/en/destination");
        if (scenario.kind) assert.equal(result.historyDelta, scenario.kind === "push" ? 1 : 0, `${side} ${scenario.id} history`);
        if (scenario.foreign) assert.ok(documents.some(([url]) => url === `${foreign}/external`), `${side} ${scenario.id} document load`);
        else if (!scenario.missing) assert.equal(documents.length, 1, `${side} ${scenario.id} must be client navigation`);
      } finally {
        await page.close();
      }
    }
    {
      const page = await browser.newPage({ userAgent: desktopChrome, serviceWorkers: "block" });
      try {
        await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        const errorFrames = await watchErrorFrames(page);
        await page.goto(`${origin}${prefix}/deliberate-first`);
        for (let click = 1; click <= 25; click++) {
          const [from, to] = click % 2 ? ["first", "second"] : ["second", "first"];
          await page.getByRole("button", { name: `leave ${from}`, exact: true }).click({ timeout: 5000 });
          const destination = `${origin}${prefix}/deliberate-${to}`;
          await page.waitForURL(destination, { timeout: 5000 }).catch(error => {
            throw new Error(`${side} deliberate redirect ${click} did not reach ${destination}`, { cause: error });
          });
        }
        await page.getByRole("button", { name: "leave second", exact: true }).waitFor({ timeout: 5000 });
        assert.equal(errorFrames(), 0, `${side} deliberate redirects`);
        saveEvidence(`${side}-deliberate-redirects.json`, JSON.stringify({ clicks: 25, url: page.url(), errorFrames: errorFrames() }) + "\n");
      } finally {
        await page.close();
      }
    }
    if (side === "start") {
      for (const link of ["self loop", "mutual loop", "effect loop"]) {
        const page = await browser.newPage({ userAgent: desktopChrome, serviceWorkers: "block" });
        let requests = 0;
        let crashed = false;
        page.on("request", () => { requests++; });
        page.on("crash", () => { crashed = true; });
        try {
          await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
          const launcher = `${origin}${prefix}/launcher`;
          await page.goto(launcher);
          await page.getByRole("link", { name: link, exact: true }).click();
          const alert = page.getByRole("alert").filter({ hasText: "Too many redirects during render" });
          await alert.waitFor({ timeout: 5000 });
          const atFallback = requests;
          await page.waitForTimeout(150);
          assert.equal(await page.evaluate(() => 6 * 7), 42);
          assert.equal(crashed, false, link);
          assert.ok(atFallback < 100, `${link} made ${atFallback} requests`);
          assert.equal(requests, atFallback, `${link} kept issuing requests after fallback`);
          await page.goBack({ waitUntil: "commit", timeout: 5000 });
          await page.waitForURL(launcher, { timeout: 5000 });
          await page.getByText("fixture launcher", { exact: true }).waitFor({ timeout: 5000 });
          assert.equal(await alert.count(), 0, `${link} did not escape on Back`);
          saveEvidence(`${side}-${link.replaceAll(" ", "-")}.json`, JSON.stringify({ requests: atFallback, crashed, escapedOnBack: true }, null, 2) + "\n");
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise(done => external.close(done));
  }
  return results;
}
async function clientControls(origin, prefix) {
  return Object.fromEntries(await Promise.all(controls.map(async ([name, slug]) => {
    const result = await request(origin, `${prefix}/client-control/${slug}`);
    assert.doesNotMatch(result.body, /<p>unexpected terminal continuation<\/p>/);
    return [name, {
      status: result.status,
      location: result.headers.location,
      notFoundBody: /<p>fixture not found<\/p>/.test(result.body),
    }];
  })));
}

function assertCrawlerControls(results, side) {
  const markers = {
    serverChild: { raw: true, markup: false },
    clientChild: { raw: false, markup: false },
    sibling: { raw: true, markup: false },
  };
  for (const [name, row] of Object.entries(results)) {
    const [, nextStatus, nextLocation] = navigation[name];
    const emptyRedirect = side === "start" && nextLocation;
    assert.deepEqual(row, {
      status: nextStatus,
      location: nextLocation,
      refresh: undefined, noindex: nextStatus === 404, bodyText: "",
      markers: emptyRedirect ? Object.fromEntries(Object.keys(markers).map(key => [key, { raw: false, markup: false }])) : markers,
    }, `${side} crawler ${name}`);
  }
}

function assertBrowserControls(results, side) {
  for (const [name, row] of Object.entries(results)) {
    const redirect = name === "redirect" || name === "permanentRedirect";
    assert.equal(row.documents[0]?.status, navigation[name][1], `${side} ${name} initial HTTP status`);
    assert.notEqual(row.terminalMs, null, `${side} ${name} did not reach its terminal UI`);
    assert.equal(row.visibleText, redirect ? "fixture redirect destination" : "fixture not found");
    if (redirect) assert.equal(row.url, "/en/destination");
    assert.ok(row.errorFrames <= 2);
    for (const marker of Object.values(guardMarkers)) assert.ok(!row.visibleText.includes(marker), marker);
  }
}

try {
  write("package.json", JSON.stringify({
    name: "stand-in-runtime-fixture", type: "module", private: true,
    scripts: { build: "next build", start: "next start" },
    dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", "web-vitals": "5.2.0", ...(browserAudit ? { playwright: "1.65.1" } : {}) },
    // @types/react-dom as a Next.js app has it (create-next-app adds it): the strict typecheck below reads
    // react-dom/server's types. Without it here, a temp folder with a node_modules above it decided the result.
    // This fixture installs even the pruned styled-jsx.ts below. Supply both Node imports
    // at the same versions migration/styled-jsx.ts emits for apps with scoped styles.
    devDependencies: {
      "@swc/core": "1.15.47", "@swc/plugin-styled-jsx": "13.19.0",
      "image-size": "2.4.0", // The fixture installs pruned static-images.ts too.
      typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/react-dom": "^19.2.0", "@types/node": "^22.0.0",
    },
  }));
  write("app/layout.tsx", `export default function Layout({children}) { return <html><body>{children}</body></html>; }`);
  write("app/page.tsx", `export default function Page() { return <p>ready</p>; }`);
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  if (browserAudit) {
    process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(dir, "browsers");
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
  }
  writeForbidden(false);
  assertNextDiagnostics();
  const missing = `export default function Missing() { return <p>fixture not found</p>; }`;
  write("app/not-found.tsx", missing);
  write("app/en/destination/page.tsx", destination);
  writeBrowserNavigation((path, body) => write(`app/${path}`, body), "");
  for (const [name, slug] of controls) writeClientControl((path, body) => write(`app/${path}`, body), name, slug, "next/navigation");
  run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
  const nextClient = await withBuiltServer(dir, { framework: "next" }, async origin => {
    const result = await clientControls(origin, "");
    const crawler = crawlerControls(origin, "", "next");
    console.log("Next crawler", JSON.stringify(crawler));
    assertCrawlerControls(crawler, "next");
    console.log("Next late", JSON.stringify(await lateControls(origin, "", "next")));
    if (browserAudit) {
      const browser = await browserControls(origin, "", "next");
      console.log("Next browser", JSON.stringify(browser));
      assertBrowserControls(browser, "next");
      console.log("Next navigations", JSON.stringify(await browserNavigations(origin, "", "next")));
    }
    return result;
  });
  for (const file of ["app", ".next", "tsconfig.json", "next-env.d.ts"]) rmSync(join(dir, file), { recursive: true, force: true });
  writeApp("layout.tsx", `export default function Layout({children}) { return <html><body>{children}</body></html>; }`);
  writeApp("page.tsx", `export default function Page() { return <p>ready</p>; }`);
  writeApp("not-found.tsx", missing);
  writeApp("examples/lazy.tsx", `export default function Lazy() { return <b>fixture lazy content</b>; }`);
  writeApp("examples/shared.tsx", shared);
  writeApp("server/page.tsx", server);
  writeApp("destination/page.tsx", destination);
  writeBrowserNavigation(writeApp, locale);
  writeApp("server/fixture.woff2", "fixture font asset; not downloaded by these HTTP probes");
  writeApp("client/[slug]/page.tsx", client);
  writeApp("imports/page.tsx", imports);
  writeApp("cache/route.ts", `
    import { cookies } from "next/headers";
    import { setCookie } from "@tanstack/react-start/server";
    import * as cache from "../../src/start/next/cache";
    export async function GET(request: Request) {
      const mode = new URL(request.url).searchParams.get("mode");
      if (mode === "start-only") {
        setCookie("login", "staged", { path: "/" });
      } else if (mode === "mixed-different" || mode === "mixed-shared") {
        const store = await cookies();
        if (mode === "mixed-shared") store.set({ name: "theme", value: "staged", path: "/" });
        setCookie("login", "native", { path: "/" });
        store.set("unrelated", "staged", { path: "/" });
        setCookie("last", "native", { path: "/" });
      } else if (mode === "separate") {
        (await cookies()).set("unrelated", "staged", { path: "/" });
      } else if (mode !== "raw") {
        const store = await cookies();
        store.set("login", "staged", { path: "/" });
        store.set("default-scope", "staged", { path: "/en" });
        store.delete("theme");
        store.set("theme", "nested", { path: "/settings" });
        store.set("theme", "domain", { path: "/", domain: "example.invalid" });
      }
      const headers = new Headers({ location: "/en" });
      for (const line of ${JSON.stringify(routeCookieLines)}) headers.append("set-cookie", line);
      return new Response(null, { status: mode === "redirect" ? 303 : 200, headers });
    }
    export async function POST() {
      cache.revalidateTag("fixture"); cache.updateTag("fixture"); cache.revalidatePath("/en/server");
      cache.refresh(); cache.unstable_expireTag("fixture"); cache.unstable_expirePath("/en/server");
      return Response.json({ revalidated: cache.wasRevalidated() });
    }`);
  for (const [name, slug] of controls) {
    writeApp(`${slug}/page.tsx`, controlBody(name, "../../src/start/next/navigation"));
    writeClientControl(writeApp, name, slug, "../../../src/start/next/navigation");
  }
  writeErrorShapes(writeApp);
  writeRouteIdShapes(writeApp);
  writeActionTypes(writeApp);
  writeForbidden(true);
  migrateFixture(dir);
  for (const file of ["next/image.tsx", "next/image-component.tsx", "next/image-props.ts", "next/root-params.ts", "next/font-google.ts"]) {
    assert.ok(existsSync(join(dir, "src/start", file)), `migration emitted ${file}`);
  }
  // Some templates are normally pruned based on usage. Install only the missing
  // copies in this synthetic fixture; real emitted files still come from the CLI.
  for (const [file, contents] of Object.entries(STAND_IN_FILES)) {
    if (file !== "next/font-google.ts" && !existsSync(join(dir, "src/start", file))) write(`src/start/${file}`, contents);
  }
  auditNodeTools();
  const negative = join(dir, "src/routes/$locale/forbidden");
  const parked = join(dir, "negative-routes");
  renameSync(negative, parked);
  // A server API mentioned by a top-level type query can survive Start's
  // client transform when TypeScript preserves imports verbatim.
  write("src/start/next/tsconfig.json", JSON.stringify({ compilerOptions: { verbatimModuleSyntax: true } }));
  run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
  // Every stand-in and the generated config, server and router, with React, TanStack and Nitro's own types,
  // under the strictest flags and the fixture's (the build wrote the route tree the router imports).
  const walk = (at) => readdirSync(at, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(at, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(at, entry.name)] : []);
  // src/router.tsx registers the app's router (its generated route tree), as a real app's tsc sees it: a
  // route id is then the tree's union, not string. The probe proves that: assigning an id the tree doesn't
  // have must be an error. (Stand-ins assigned a plain string to NotFoundError.routeId, which only a
  // registered router rejects.)
  const routeIdProbe = join(dir, "route-id-probe.ts");
  write("route-id-probe.ts", `import type { NotFoundError } from "@tanstack/react-router";\nimport "./src/router";\nexport const routeIdProbe: NotFoundError["routeId"] = "/no-such-route-id";\n`);
  const typed = strictTypecheck(dir, [
    ...walk(join(dir, "src/start")),
    ...walk(join(dir, "src/routes")),
    // The action module the migration rewrote: its server function wrappers are ours.
    join(dir, "app/[locale]", actionTypesModule),
    ...["vite.config.ts", "app.config.ts", "src/server.ts", "src/router.tsx"].map((file) => join(dir, file)),
    routeIdProbe,
  ]);
  rmSync(routeIdProbe, { force: true });
  for (const [set, errors] of Object.entries(typed)) {
    const probeErrors = errors.filter((error) => error.startsWith("route-id-probe.ts("));
    assert.ok(probeErrors.some((error) => /^route-id-probe\.ts\(3,14\): error TS2322:/.test(error)), `${set}: the registered router types route ids (the probe's unknown id must be an error)`);
    typed[set] = errors.filter((error) => !probeErrors.includes(error));
  }
  // No error is tolerated: every one is an error an app owner's tsc reports after the migration.
  const strict = strictReport(typed);
  assert.equal(strict, "", `the migration's own files typecheck under strict flags, with the app's router registered:\n${strict}`);
  console.log("stand-ins, route files, vite.config.ts, app.config.ts, src/server.ts and src/router.tsx typecheck under the strictest flags and the fixture's, with the app's router registered");

  const failures = [];
  const check = (label, fn) => {
    try { fn(); }
    catch (error) { failures.push(new Error(label, { cause: error })); }
  };
  const startClient = await withBuiltServer(dir, { framework: "start", ready: locale }, async origin => {
    for (const mode of ["start-only", "raw", "separate", "staged", "redirect", "mixed-different", "mixed-shared", "start-only"]) {
      const response = await fetch(`${origin}${locale}/cache?mode=${mode}`, { redirect: "manual" });
      check(`route cookie order: ${mode}`, () => {
        assert.equal(response.status, mode === "redirect" ? 303 : 200);
        assert.equal(response.headers.get("location"), "/en");
        const actual = response.headers.getSetCookie();
        if (mode === "start-only") {
          assert.equal(JSON.stringify(actual) === JSON.stringify([...routeCookieLines.slice(1), "login=staged; Path=/"]),
            true, "native Start helper precedence must not depend on an earlier shim request");
          return;
        }
        if (mode === "separate") {
          assert.equal(JSON.stringify(actual) === JSON.stringify([...routeCookieLines, "unrelated=staged; Path=/"]),
            true, "unrelated staged cookies should keep Start's ordinary append behavior");
          return;
        }
        if (mode === "mixed-different" || mode === "mixed-shared") {
          const expected = [...routeCookieLines.slice(1), "login=native; Path=/", "unrelated=staged; Path=/", "last=native; Path=/"];
          assert.equal(JSON.stringify(actual) === JSON.stringify(expected),
            true, "only a name written by the shim and returned by the route should change precedence");
          return;
        }
        assert.equal(JSON.stringify(actual.slice(-routeCookieLines.length)) === JSON.stringify(routeCookieLines),
          true, "explicit cookie lines must be sent verbatim, in order");
        const retained = mode === "raw" ? [] : ["default-scope=staged; Path=/en", "theme=nested; Path=/settings", "theme=domain; Domain=example.invalid; Path=/"];
        assert.equal(JSON.stringify(actual.slice(0, -routeCookieLines.length).sort()) === JSON.stringify(retained.sort()),
          true, "only staged cookies at other explicit paths or domains should remain");
      });
    }
    const imported = await request(origin, `${locale}/imports`);
    check("RSC module import audit", () => {
      assert.equal(imported.status, 200);
      for (const file of importPaths) assert.ok(imported.body.includes(`<li>${file}</li>`), file);
    });
    for (const [url, markers] of [
      ["/server", [
        /fixture header(?:(?:<!-- -->)|:)*fixture cookie/, /fixture cache/, /fixture inter and local/,
        /root locale (?:<!-- -->)?en/, /User-agent: \*/i, /fixture response/,
        /<title>fixture page metadata<\/title>/, /fixture\.invalid/, /audit=yes/,
      ]],
      ["/client/example?search=value", [/client\/example.*example.*value.*function/, /fixture browser-only fallback/, /\/server#format-url/]],
    ]) {
      const result = await request(origin, locale + url, { headers: { "x-fixture-probe": "fixture header", cookie: "fixture=fixture%20cookie" } });
      check(url, () => {
        assert.equal(result.status, 200);
        for (const marker of [
          /<a[^>]*href="\/\?audited=yes"[^>]*>fixture link<\/a>/,
          /<img[^>]*alt="fixture image"[^>]*src="\/fixture\.svg"/,
          /<img[^>]*alt="fixture props"[^>]*src="\/props\.svg"/,
          /<form[^>]*action="\/server"/, /fixture error/,
          /data-fonts="[^"]+"/, /<b>fixture lazy content<\/b>/,
          ...markers,
        ]) assert.match(result.body, marker, `${url}: ${marker}`);
        assert.doesNotMatch(result.body, /<script[^>]+id="fixture-script"/, "afterInteractive Script only installs in a browser");
      });
    }
    for (const [name, [, status, location]] of Object.entries(navigation)) {
      const result = await request(origin, `${locale}/${name.toLowerCase().replaceAll("_", "-")}`);
      check(name, () => {
        assert.equal(result.status, status);
        if (location) assert.equal(result.headers.location, location);
        else assert.match(result.body, /fixture not found/);
      });
    }
    for (const shape of Object.keys(errorShapes)) {
      const result = await request(origin, `${locale}/error-shape/${shape}`);
      check(`error.tsx shape ${shape}`, () => assert.match(result.body, new RegExp(`fixture error shape ${shape}`)));
    }
    const cache = await request(origin, `${locale}/cache`, { method: "POST" });
    check("cache mutation request", () => {
      assert.equal(cache.status, 200);
      assert.deepEqual(JSON.parse(cache.body), { revalidated: true });
    });
    const result = await clientControls(origin, locale);
    const crawler = crawlerControls(origin, locale, "start");
    console.log("Start crawler", JSON.stringify(crawler));
    assertCrawlerControls(crawler, "start");
    console.log("Start late", JSON.stringify(await lateControls(origin, locale, "start")));
    if (browserAudit) {
      const browser = await browserControls(origin, locale, "start");
      console.log("Start browser", JSON.stringify(browser));
      assertBrowserControls(browser, "start");
      console.log("Start navigations", JSON.stringify(await browserNavigations(origin, locale, "start")));
      const shapes = await errorShapesBrowser(origin, locale);
      console.log("Start error.tsx shapes", JSON.stringify(shapes));
      check("error.tsx shapes in a browser", () => assert.deepEqual(shapes, { none: "rendered", error: "rendered", reset: "rendered, then the error again", retry: "rendered, then the page", pageErrors: [] }));
    }
    return result;
  });
  assert.deepEqual(failures.map(error => ({ case: error.message, error: error.cause?.message })), []);
  console.log(`RSC import audit: ${importPaths.length} templates, ${importPaths.flatMap(runtimeExports).length} exports; ${nodeOnlyPaths.length} Node tooling modules, ${nodeOnlyPaths.flatMap(runtimeExports).length} exports under native react-server`);
  assert.deepEqual(nextClient, Object.fromEntries(Object.entries(navigation).map(([name, [, status, location]]) => [
    name, { status, location, notFoundBody: false },
  ])));
  assert.deepEqual(startClient, nextClient);
  if (browserAudit) await rootNotFoundBrowser();
  renameSync(parked, negative);
  const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { cwd: dir, encoding: "utf8" });
  assert.ifError(build.error);
  assert.equal(build.signal, null);
  if (build.status !== 0) {
    const output = build.stdout + build.stderr;
    for (const hook of forbidden) assert.match(output, new RegExp(`${hook}[^\\n]*(?:client|server)|(?:client|server)[^\\n]*${hook}\\b`, "i"));
    console.log("Start rejected the RSC navigation hooks before boot");
  } else {
    let serverLog = "";
    await withBuiltServer(dir, { framework: "start", ready: locale, onServerLog: line => { serverLog += line; } }, async origin => {
      for (const hook of clientOnlyCalls) {
        const result = await request(origin, `${locale}/forbidden/${hook.toLowerCase()}`);
        assert.equal(result.status, 500, hook);
        assert.doesNotMatch(result.body, /<p>unexpected hook continuation<\/p>/, hook);
      }
    });
    for (const hook of clientOnlyCalls) assert.match(serverLog, new RegExp(`\\b${hook} needs a Client Component\\.`), hook);
    console.log(`Start named all ${clientOnlyCalls.length} invalid RSC hook calls before executing React hooks`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  console.log(`Stand-in production fixture: ${((performance.now() - startedAt) / 1000).toFixed(1)}s`);
}

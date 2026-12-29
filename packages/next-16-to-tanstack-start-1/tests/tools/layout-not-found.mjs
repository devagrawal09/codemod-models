import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { request } from "./built-fixture.mjs";

export function layoutNotFoundFixture() {
  const files = {};
  const rows = [];
  const page = 'export default function Page() { return <p data-fixture="page">Fixture page</p> }';
  const missing = (name) => `import { ShellData } from "@/app/shell-data";
export default function Missing() { return <p data-fixture="missing:${name}"><ShellData /></p> }`;
  const shell = (name, first = "", imports = "") => `${imports}
export default async function Layout({children, params}) { ${first}
  return <section data-fixture="${name}">{children}</section>
}`;
  const guard = 'import { notFound } from "next/navigation";';
  files["tsconfig.json"] = JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./*"] } } });
  files["app/not-found.tsx"] = missing("root");
  files["app/layout.tsx"] = 'import { Hydrated } from "./shell-data"; export default function Root({children}) { return <html><body><main data-fixture="root">{children}<Hydrated /></main></body></html> }';
  for (const kind of ["layout", "page"]) {
    for (const boundary of ["root", "parent", "own", "all"]) {
      const id = `${kind}-${boundary}`;
      const parent = `app/${id}`;
      const child = `${parent}/section`;
      files[`${parent}/layout.tsx`] = shell("parent");
      files[`${child}/layout.tsx`] = kind === "layout" ? shell("child", "notFound();", guard) : shell("child");
      files[`${child}/leaf/page.tsx`] = kind === "page"
        ? `${guard}\nexport default function Page() { notFound(); }` : page;
      if (boundary === "parent" || boundary === "all") files[`${parent}/not-found.tsx`] = missing("parent");
      if (boundary === "own" || boundary === "all") files[`${child}/not-found.tsx`] = missing("child");
      if (boundary === "all" && kind === "page") files[`${child}/leaf/not-found.tsx`] = missing("leaf");
      rows.push(`/${id}/section/leaf`);
    }
  }
  files["app/shell-data.tsx"] = `"use client";
import { createContext, useContext, useEffect } from "react";
const Data = createContext("no-shell-data");
export function Hydrated() { useEffect(() => { document.documentElement.dataset.hydrated = "yes"; }, []); return null }
export function ShellProvider({ value, children }) { return <Data.Provider value={value}>{children}</Data.Provider> }
export function ShellData() { return <span data-shell-value>{useContext(Data)}</span> }
`;
  files["app/(protected)/layout.tsx"] = `import { ShellProvider } from "../shell-data";
export default async function Protected({children}) {
  const data = await Promise.resolve("parent-data");
  return <section data-fixture="protected"><header>{data}</header><ShellProvider value={data}>{children}</ShellProvider></section>;
}`;
  files["app/(protected)/not-found.tsx"] = missing("protected");
  files["app/(protected)/(throwing)/layout.tsx"] = shell("group", "await Promise.resolve(); notFound();", guard);
  files["app/(protected)/(throwing)/grouped/page.tsx"] = page;
  files["app/(protected)/dynamic/[slug]/layout.tsx"] = shell("dynamic",
    'const { slug } = await params; await new Promise(resolve => setTimeout(resolve, 20)); if (slug === "missing") notFound();',
    guard + '\nexport async function generateMetadata({ params }) { const { slug } = await params; return { title: "layout:" + slug }; }');
  files["app/(protected)/dynamic/[slug]/page.tsx"] = 'export async function generateMetadata() { return { title: "page:title" }; }\n' + page;
  files["app/(protected)/vault/layout.tsx"] = shell("vault");
  files["app/(protected)/vault/sub/page.tsx"] = page;
  rows.push("/grouped", "/dynamic/missing", "/dynamic/open", "/vault");
  // Throwing layouts that read a record for their metadata, and log what runs. Rows: the
  // layout's own URL (no page serves it) and a page below it, per not-found placement.
  const metaRows = [];
  const guardRows = [];
  const ran = (name) => `console.error("RAN:${name}");`;
  const throwing = (id, name) => `${guard}
export const dynamic = "force-dynamic";
const record = async () => { await new Promise(resolve => setTimeout(resolve, 5)); return "SECRET-RECORD-${name}"; };
export async function generateMetadata() { ${ran(`meta:${name}`)} return { title: "BLOCKED-LAYOUT-TITLE-${name} " + await record() }; }
export default async function Layout({children}) { ${ran(`guard:${name}`)}
  const data = await Promise.resolve("BLOCKED-DATA-${name}");
  if (await record()) notFound();
  return <section data-fixture="${id}">{data}{children}</section>
}`;
  const blockedPage = (name) => `export const dynamic = "force-dynamic";
export async function generateMetadata() { ${ran(`page-meta:${name}`)} return { title: "BLOCKED-PAGE-TITLE-${name}" }; }
export default function Page() { ${ran(`page:${name}`)} return <p data-fixture="page">BLOCKED-PAGE-${name}</p> }`;
  for (const boundary of ["root", "parent", "own", "all", "error", "nested"]) {
    const id = `meta-${boundary}`;
    const parent = `app/${id}`;
    const child = `${parent}/section`;
    files[`${parent}/layout.tsx`] = `export const dynamic = "force-dynamic";
export default async function Layout({children}) { ${ran(`parent:${id}`)} return <section data-fixture="parent">{children}</section> }`;
    files[`${child}/layout.tsx`] = throwing("child", id);
    if (boundary === "parent" || boundary === "all") files[`${parent}/not-found.tsx`] = missing("parent");
    if (boundary === "own" || boundary === "all") files[`${child}/not-found.tsx`] = missing("child");
    if (boundary === "error") files[`${parent}/error.tsx`] = '"use client";\nexport default function Failure() { return <p data-fixture="error">error</p> }';
    if (boundary === "nested") {
      files[`${child}/inner/layout.tsx`] = throwing("inner", `${id}-inner`);
      files[`${child}/inner/leaf/page.tsx`] = blockedPage(id);
      metaRows.push(`/${id}/section/inner/leaf`);
      guardRows.push(`/${id}/section`, `/${id}/section/inner`);
    } else {
      files[`${child}/leaf/page.tsx`] = blockedPage(id);
      if (boundary === "all") files[`${child}/leaf/not-found.tsx`] = missing("leaf");
      metaRows.push(`/${id}/section/leaf`);
      guardRows.push(`/${id}/section`);
    }
  }
  // URLs no page serves under a throwing layout, whatever the router matches for them: Next answers
  // its root 404 and runs nothing of the layout.
  const unmatchedRows = [];
  for (const boundary of ["root", "parent", "own", "all", "error"])
    unmatchedRows.push(`/meta-${boundary}/section/nonexistent`, `/meta-${boundary}/section/leaf/extra`);
  unmatchedRows.push("/meta-nested/section/inner/nonexistent");
  // The same under layouts with no guard: the router's deepest match is a layout that carries its
  // ancestor's not-found (page-*/section, (protected)/vault, cp/cl, a client layout), or one that doesn't.
  files["app/cp/layout.tsx"] = `export const dynamic = "force-dynamic";
export default async function Layout({children}) { ${ran("parent:cp")} return <section data-fixture="parent">{children}</section> }`;
  files["app/cp/not-found.tsx"] = missing("parent");
  files["app/cp/cl/layout.tsx"] = '"use client";\nexport default function Client({children}) { return <div data-fixture="client">{children}</div> }';
  files["app/cp/cl/leaf/page.tsx"] = page;
  unmatchedRows.push("/page-parent/section/zzz", "/page-all/section/zzz", "/page-parent/zzz", "/vault/zzz", "/cp/cl/zzz", "/cp/zzz");
  // A dynamic throwing layout below a parent not-found: it throws for "bad" and for a slug ending in
  // "bad"; its metadata, guard and page print the slug they got, so an encoded slug is compared too.
  files["app/d/layout.tsx"] = `export const dynamic = "force-dynamic";
export default async function Layout({children}) { ${ran("parent:d")} return <section data-fixture="parent">{children}</section> }`;
  files["app/d/not-found.tsx"] = missing("parent");
  files["app/d/[slug]/layout.tsx"] = `${guard}
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) { const { slug } = await params; console.error("RAN:meta:d:" + encodeURIComponent(slug)); return { title: "D-TITLE-" + slug + " SECRET-RECORD-d" }; }
export default async function Layout({children, params}) { const { slug } = await params; console.error("RAN:guard:d:" + encodeURIComponent(slug));
  if (slug.endsWith("bad")) notFound();
  return <section data-fixture="d" data-value={"layout:" + slug}>{children}</section>
}`;
  files["app/d/[slug]/page.tsx"] = `export const dynamic = "force-dynamic";
export default async function Page({ params }) { const { slug } = await params; console.error("RAN:page:d:" + encodeURIComponent(slug)); return <p data-fixture="page" data-value={"page:" + slug}>page</p> }`;
  unmatchedRows.push("/d/bad/nonexistent", "/d/ok/nonexistent");
  const paramRows = ["/d/bad", "/d/a%2Fbad", "/d/a%2Fb", "/d/a%20b"];
  // A guard that fails with an error, not notFound(): its metadata must not run after it.
  // (It can also call notFound(), so the migration runs it as a guard before its children.)
  files["app/gerr/layout.tsx"] = `${guard}
export const dynamic = "force-dynamic";
export async function generateMetadata() { ${ran("meta:gerr")} return { title: "GERR-TITLE SECRET-RECORD-gerr" }; }
export default async function Layout({children}) { ${ran("guard:gerr")}
  const state = await Promise.resolve("failing");
  if (state === "missing") notFound();
  if (state === "failing") throw new Error("GUARD-FAILURE");
  return <section>{children}</section>
}`;
  files["app/gerr/leaf/page.tsx"] = blockedPage("gerr");
  // A throwing layout over a route handler (Next runs the handler, not the layout) and over a
  // required catch-all (its bare URL is no page).
  files["app/rh/layout.tsx"] = throwing("child", "rh");
  files["app/rh/api/route.ts"] = `export const dynamic = "force-dynamic";
export async function GET() { ${ran("handler:rh")} return new Response("RH-HANDLER"); }`;
  files["app/rq/layout.tsx"] = throwing("child", "rq");
  files["app/rq/[...slug]/page.tsx"] = blockedPage("rq");
  // A required catch-all's bare URL with no guard above it, under a parent not-found.
  files["app/rp/layout.tsx"] = `export const dynamic = "force-dynamic";
export default async function Layout({children}) { ${ran("parent:rp")} return <section data-fixture="parent">{children}</section> }`;
  files["app/rp/not-found.tsx"] = missing("parent");
  files["app/rp/[...slug]/page.tsx"] = `export const dynamic = "force-dynamic";
export default function Page() { ${ran("page:rp")} return <p data-fixture="page">page</p> }`;
  const otherRows = ["/gerr/leaf", "/rh/api", "/rh/nonexistent", "/rq", "/rq/x", "/rp", "/rp/x"];
  // Requested after each row: once its line is in the server's log, every line the row printed is.
  files["app/sync/route.ts"] = `export const dynamic = "force-dynamic";
export async function GET(request) { console.error("SYNC:" + new URL(request.url).searchParams.get("n")); return new Response("ok"); }`;
  const links = [...rows, ...metaRows, ...guardRows, ...unmatchedRows, ...paramRows, ...otherRows];
  files["app/page.tsx"] = `import Link from "next/link";
export default function Home() { return <nav style={{paddingBlock: 1000}}><input aria-label="Draft" />${links.map(path => `<Link prefetch={false} href="${path}">${path}</Link>`).join("")}</nav> }`;
  return { files, rows, metaRows, guardRows, unmatchedRows, paramRows, otherRows };
}

/**
 * `log` (optional) returns everything the server printed so far: the row then also lists the
 * fixture's `RAN:` lines printed while it was answered (requests run one at a time), and
 * whether a blocked record, data or page appears anywhere in the answer.
 */
let syncs = 0;

export async function layoutNotFoundHttp(origin, rows, log, { timeout = 15_000 } = {}) {
  const out = {};
  for (const path of rows) {
    const before = log?.().length ?? 0;
    const { status, body } = await request(origin, path, { signal: AbortSignal.timeout(timeout) });
    const head = body.split("</head>", 1)[0];
    out[path] = {
      status,
      markers: [...new Set([...body.matchAll(/<[^>]+ data-fixture="([^"]+)"/g)].map(match => match[1]))],
      data: body.match(/<span data-shell-value(?:="[^"]*")?>([^<]+)<\/span>/)?.[1] ?? null,
      title: head.match(/<title>([^<]*)<\/title>/)?.[1] ?? null,
      noindex: /<meta[^>]+name="robots"[^>]+content="noindex"/.test(head),
    };
    if (log) {
      // The server's stderr reaches us after the response: wait for the line /sync prints, which
      // the server writes after every line this row printed.
      const sync = `SYNC:${++syncs}`;
      const synced = await request(origin, `/sync?n=${syncs}`, { signal: AbortSignal.timeout(timeout) });
      assert.equal(synced.status, 200, `/sync after ${path}`);
      for (const start = Date.now(); !log().slice(before).includes(sync);) {
        if (Date.now() - start > 30_000) throw new Error(`${path}: the server never printed ${sync}`);
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      const printed = log().slice(before).split(sync, 1)[0] ?? "";
      Object.assign(out[path], {
        // Next can stream a 404's <title> after </head>: the browser still shows the first one.
        title: body.match(/<title>([^<]*)<\/title>/)?.[1] ?? null,
        // What a layout and a page rendered of their params (data-value), and a handler's plain body.
        values: [...new Set([...body.matchAll(/ data-value="([^"]*)"/g)].map(match => match[1]))],
        plain: body.startsWith("<") ? null : body,
        ran: [...new Set([...printed.matchAll(/RAN:([\w:%.-]+)/g)].map(match => match[1]))].sort(),
        secretRecord: body.includes("SECRET-RECORD"),
        blockedData: /BLOCKED-(DATA|PAGE)-/.test(body),
      });
    }
  }
  return out;
}

const watched = new WeakMap();

/** Keep what a page logs and which of its requests fail, for hydrated()'s report. */
function watch(page) {
  const seen = [];
  watched.set(page, seen);
  page.on("console", message => seen.push(`console.${message.type()}: ${message.text()}`));
  page.on("pageerror", error => seen.push(`pageerror: ${error.message}`));
  page.on("requestfailed", request => seen.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ""}`));
  page.on("response", response => { if (response.status() >= 500) seen.push(`response ${response.status()}: ${response.url()}`); });
}

/**
 * Wait for the fixture's root to hydrate. If it doesn't within 45s, print what the page logged, failed
 * or was doing. On the migrated side that fails the test: hydrating is part of what it checks. On
 * Next's side (the reference; once, on macOS under load, its home page loaded after a document 404
 * navigation never hydrated) the page is reloaded once, and a second failure fails the test.
 */
async function hydrated(page, side) {
  const done = () => document.documentElement.dataset.hydrated === "yes";
  try {
    await page.waitForFunction(done, null, { timeout: 45_000 });
  } catch (error) {
    const state = await page.evaluate(() => ({ url: location.href, readyState: document.readyState, scripts: document.scripts.length, title: document.title }))
      .catch(cause => String(cause));
    console.error(`[layout not-found] ${side}: not hydrated after 45s${side === "next" ? "; reloading once" : ""}:`, JSON.stringify(state), String(error).split("\n", 1)[0]);
    for (const line of (watched.get(page) ?? []).slice(-40)) console.error("  ", line);
    if (side !== "next") throw error;
    await page.reload();
    await page.waitForFunction(done, null, { timeout: 45_000 });
  }
}

/** Load each path as a document and read it once hydrated: Next can stream the title into the body. */
export async function layoutNotFoundDocuments(dir, origin, paths, side) {
  const { chromium } = await import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch();
  const out = {};
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    // A busy machine can take longer than Playwright's 30s default to load or hydrate.
    page.setDefaultTimeout(90_000);
    watch(page);
    for (const path of paths) {
      const response = await page.goto(origin + path);
      await hydrated(page, side);
      await page.locator("[data-fixture^='missing:']").first().waitFor();
      out[path] = { status: response.status(), ...await page.evaluate(() => ({
        markers: [...new Set(Array.from(document.querySelectorAll("[data-fixture]"), el => el.dataset.fixture))],
        data: document.querySelector("[data-shell-value]")?.textContent ?? null,
        title: document.title || null,
      })) };
    }
    return out;
  } finally {
    await browser.close();
  }
}

export async function layoutNotFoundBrowser(dir, origin, expected, side) {
  const { chromium } = await import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch();
  const out = {};
  // Only addresses without a page need a document: like Next, let the server resolve
  // files, redirects and rewrites before showing the root 404. A page can itself call notFound().
  const { guardRows, unmatchedRows } = layoutNotFoundFixture();
  const documents = new Set(["/vault", ...guardRows, ...unmatchedRows, "/rq", "/rp"]);
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === origin ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    // A busy machine can take longer than Playwright's 30s default to load or hydrate.
    page.setDefaultTimeout(90_000);
    watch(page);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (["warning", "error"].includes(message.type()) && /hydrat|react error|did not match|minified react/i.test(message.text()))
        errors.push(message.text());
    });
    const snapshot = () => page.evaluate(() => ({
      markers: [...new Set(Array.from(document.querySelectorAll("[data-fixture]"), el => el.dataset.fixture))],
      data: document.querySelector("[data-shell-value]")?.textContent ?? null,
      title: document.title || null,
      noindex: document.querySelector('meta[name="robots"][content="noindex"]') !== null,
    }));
    for (const [path, row] of Object.entries(expected)) {
      await page.goto(origin);
      await hydrated(page, side);
      const document404 = documents.has(path);
      if (document404) {
        await page.getByLabel("Draft").fill(path);
        await page.evaluate(() => window.scrollTo(0, 850));
      }
      await page.evaluate(() => { window.__fixtureNavigation = true; });
      const statuses = new Set();
      const record = response => {
        const pathname = new URL(response.url()).pathname;
        if (pathname === path || pathname.startsWith("/_serverFn/"))
          statuses.add(`${response.request().resourceType()}:${response.status()}`);
      };
      page.on("response", record);
      try {
        await page.getByRole("link", { name: path, exact: true }).click();
        await page.waitForURL(origin + path);
        await page.locator(row.status === 404 ? "[data-fixture^='missing:']" : "[data-fixture='page']").first().waitFor();
      } finally {
        page.off("response", record);
      }
      const sameDocument = await page.evaluate(() => window.__fixtureNavigation === true);
      if (!document404 && side !== "next") assert.equal(sameDocument, true, `${side} ${path}: full navigation instead of client navigation`);
      console.log(`${side} navigation ${path}: ${sameDocument ? "client" : "document"} (${[...statuses].join(", ") || "cached"})`);
      out[path] = await snapshot();
      if (document404) {
        const label = `${side} ${path}`;
        assert.equal(sameDocument, false, label);
        assert.ok(statuses.has("document:404"), label);
        assert.deepEqual(out[path].markers, ["root", "missing:root"], label);
        assert.equal(out[path].data, "no-shell-data", label);
        await page.goBack();
        await page.waitForURL(origin + "/");
        await hydrated(page, side);
        assert.equal(await page.getByLabel("Draft").inputValue(), path, label);
        assert.equal(await page.evaluate(() => window.scrollY), 850, label);
      }
    }
    if (side === "start") for (const path of ["/grouped", "/dynamic/missing"].filter(path => path in expected)) {
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 404, `${path}: document status`);
      await hydrated(page, side);
      assert.deepEqual(await snapshot(), out[path], `${path}: hydration from a 404 document`);
    }
    assert.deepEqual(errors, [], "browser hydration errors");
    return out;
  } finally {
    await browser.close();
  }
}

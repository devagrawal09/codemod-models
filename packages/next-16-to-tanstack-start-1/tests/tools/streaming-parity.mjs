// Real production Next and migrated Start, one build per side. The CLI can be
// overridden to replay against the exact published binary for the synthetic comparison.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, buildMigrated, request, run, withBuiltServer } from "./built-fixture.mjs";

const inputs = process.argv.slice(2).filter((arg) => !["--browser", "--external-browser"].includes(arg));
const useBrowser = process.argv.includes("--browser");
const externalBrowser = process.argv.includes("--external-browser");
assert.ok(!externalBrowser || (useBrowser && process.env.PLAYWRIGHT_MODULE), "--external-browser requires --browser and PLAYWRIGHT_MODULE");
const stage = inputs[0] ?? "both";
assert.ok(["next", "start", "both"].includes(stage), "choose next, start, or both");
const dir = inputs[1] ? resolve(inputs[1]) : mkdtempSync(resolve(tmpdir(), "model-test-streaming-"));
assert.ok(!existsSync(resolve(dir, "src/start/migration.json")), "use a fresh fixture directory");
const measured = { next: new Map(), start: new Map() };
const wait = 'await new Promise((resolve) => setTimeout(resolve, 450));';
const fail = `${wait} throw new Error("PRIVATE_FAILURE");`;
const layout = 'export default function Layout({ children }) { return <section data-marker="layout">{children}</section>; }';
const page = 'export default function Page() { return <p data-marker="page">normal page</p>; }';
const loading = 'export default function Loading() { return <p data-marker="loading">loading</p>; }';
const error = '"use client"; export default function ErrorView({ error }) { return <p data-marker="error">{error.digest}</p>; }';
const missing = 'export default function Missing() { return <p data-marker="missing">fixture not found</p>; }';
const document = 'export default function Layout({ children }) { return <html><body>{children}</body></html>; }';
const suspense = `import { Suspense } from "react"; async function Inner() { ${fail} }
export default function Page() { return <Suspense fallback={<p data-marker="loading">loading</p>}><Inner /></Suspense>; }`;
const browser = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const bot = "Twitterbot/1.0";
// Playwright's default headless Chromium. Start's renderer (isbot) takes it for a crawler; Next.js doesn't.
const headless = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36";
const agents = { browser, bot, headless };
const formChunk = "FORM_CHUNK_OF_TYPED_AFTER_LOAD";
const browserResults = {};
const cases = [];
const dynamic = 'export const dynamic = "force-dynamic";\n';
const nestedSignals = { redirect: 307, permanentRedirect: 308, notFound: 404 };

function write(path, contents) {
  const dest = resolve(dir, path);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, contents);
}
function add(path, file, source) {
  write(`app/${path}/${file}.jsx`, source);
}
function boundaries(path, key) {
  if (key === "error" || key === "both") add(path, "error", error);
  if (key === "loading" || key === "both" || key === "ancestor") add(path, "loading", loading);
}
function fixture() {
  write("package.json", JSON.stringify({
    name: "streaming-parity", private: true, type: "module",
    scripts: { build: "next build", start: "next start" },
    dependencies: { next: "16.4.6", react: "19.2.0", "react-dom": "19.2.0" },
    devDependencies: {
      typescript: "5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0",
      ...(useBrowser && !externalBrowser ? { playwright: "1.65.1" } : {}),
    },
  }));
  write(".gitignore", "node_modules/\n.next/\n.output/\n");
  // One root layout: the migration stops on Next.js's multiple root layouts, since Start
  // renders one document. The (root-error) group keeps its error boundary beside its pages.
  write("app/layout.jsx", document);
  add("(root-error)", "error", error);
  add("(root-error)/root-error", "page", `${dynamic}export default async function Page() { ${fail} }`);
  cases.push("root-error");
  write("app/global-error.jsx", '"use client"; export default function GlobalError() { return <html><body><p data-marker="global-error">global error</p></body></html>; }');
  add("(matrix)/root-global-error", "page", `${dynamic}export default async function Page() { ${fail} }`);
  cases.push("root-global-error");
  boundaries("(matrix)/template-error", "error");
  add("(matrix)/template-error", "template", layout);
  add("(matrix)/template-error", "page", `${dynamic}export default async function Page() { ${fail} }`);
  cases.push("template-error");
  for (const kind of ["page", "sync", "layout", "page-meta", "layout-meta", "redirect", "missing"]) {
    for (const boundary of ["none", "error", "loading", "both", ...(kind.includes("layout") ? ["ancestor"] : [])]) {
      const name = `${kind}-${boundary}`;
      cases.push(name);
      const parent = `(matrix)/${name}`;
      const segment = boundary === "ancestor" ? `${parent}/child` : parent;
      boundaries(parent, boundary);
      if (boundary === "ancestor") cases[cases.length - 1] += "/child";
      if (kind === "layout" || kind === "layout-meta") {
        add(segment, "layout", kind === "layout" ? `export default async function Layout() { ${fail} }` : `${layout}\nexport async function generateMetadata() { ${fail} }`);
      } else if (kind === "redirect" || kind === "missing") {
        const control = kind === "redirect" ? 'redirect("/destination");' : "notFound();";
        add(segment, "page", `${dynamic}import { ${kind === "redirect" ? "redirect" : "notFound"} } from "next/navigation";
export default async function Page() { ${wait} ${control} }`);
        if (kind === "missing") add(segment, "not-found", missing);
        continue;
      }
      const source = kind === "page" ? `export default async function Page() { ${fail} }`
        : kind === "sync" ? 'export default function Page() { throw new Error("PRIVATE_FAILURE"); }'
        : kind === "page-meta" ? `${page}\nexport async function generateMetadata() { ${fail} }` : page;
      add(segment, "page", dynamic + source);
    }
  }
  for (const kind of ["page", "sync", "layout", "page-meta", "layout-meta"]) {
    const segment = `(matrix)/${kind}-suspense`;
    cases.push(`${kind}-suspense`);
    if (kind === "layout" || kind === "layout-meta") {
      add(segment, "layout", `${suspense.replace("function Page()", "function Layout()")}
${kind === "layout-meta" ? `export async function generateMetadata() { ${fail} }` : ""}`);
      if (kind === "layout-meta") add(segment, "layout", `import { Suspense } from "react";
export default function Layout({ children }) { return <Suspense fallback={<p data-marker="loading">loading</p>}>{children}</Suspense>; }
export async function generateMetadata() { ${fail} }`);
      add(segment, "page", dynamic + page);
    } else if (kind === "page-meta") {
      add(segment, "page", `${dynamic}import { Suspense } from "react";
async function Inner() { ${wait} return <p data-marker="page">normal page</p>; }
export default function Page() { return <Suspense fallback={<p data-marker="loading">loading</p>}><Inner /></Suspense>; }
export async function generateMetadata() { ${fail} }`);
    } else add(segment, "page", dynamic + (kind === "sync" ? suspense.replace(`async function Inner() { ${fail} }`, 'function Inner() { throw new Error("PRIVATE_FAILURE"); }') : suspense));
  }
  for (const kind of ["page", "layout-meta"]) {
    const path = `${kind}-ancestor-suspense`;
    const segment = `(matrix)/${path}`;
    add(segment, "layout", `import { Suspense } from "react";
export default function Layout({ children }) { return <Suspense fallback={<p data-marker="loading">loading</p>}><main>{children}</main></Suspense>; }`);
    if (kind === "layout-meta") add(`${segment}/child`, "layout", `${layout}\nexport async function generateMetadata() { ${fail} }`);
    add(`${segment}/child`, "page", dynamic + (kind === "page" ? `export default async function Page() { ${fail} }` : page));
    cases.push(`${path}/child`);
  }
  add("(matrix)/destination", "page", page);
  add("(matrix)/healthy-meta", "page", `${dynamic}${page}
export async function generateMetadata() { ${wait} return { title: "fixture title" }; }`);
  cases.push("healthy-meta");
  for (const boundary of ["none", "error", "loading"]) {
    const nested = `nested-child-${boundary}`;
    boundaries(`(matrix)/${nested}`, boundary);
    add(`(matrix)/${nested}`, "page", `${dynamic}
async function Child() { ${fail} }
export default function Page() { return <main><section><Child /></section></main>; }`);
    cases.push(nested);
    const client = `client-ssr-${boundary}`;
    boundaries(`(matrix)/${client}`, boundary);
    add(`(matrix)/${client}`, "bomb", '"use client"; export default function Bomb() { throw new Error("PRIVATE_FAILURE"); }');
    add(`(matrix)/${client}`, "page", `${dynamic}
import Bomb from "./bomb"; export default function Page() { return <Bomb />; }`);
    cases.push(client);
  }
  add("(matrix)/nested-child-slow", "page", `${dynamic}
async function Child() { ${wait} return <p data-marker="slow-child">slow child</p>; }
export default function Page() { return <main><Child /></main>; }`);
  cases.push("nested-child-slow");
  add("(matrix)/nested-child-sibling-suspense", "page", `${dynamic}
import { Suspense } from "react";
async function Child() { ${fail} }
export default function Page() { return <main><Suspense><p>Unrelated</p></Suspense><Child /></main>; }`);
  cases.push("nested-child-sibling-suspense");
  add("(matrix)/nested-child-map", "page", `${dynamic}
async function Child() { ${fail} }
export default function Page() { return <main>{[1, 2].map((id) => <Child key={id} />)}</main>; }`);
  cases.push("nested-child-map");
  add("(matrix)/nested-layout-error-child", "layout", `
async function Child() { ${fail} }
export default function Layout({ children }) { return <main>{children}<Child /></main>; }`);
  add("(matrix)/nested-layout-error-child", "page", dynamic + page);
  cases.push("nested-layout-error-child");
  add("(matrix)/nested-child-prop", "tabs", '"use client"; export default function Tabs({ panel }) { return panel.sections[0].content; }');
  add("(matrix)/nested-child-prop", "page", `${dynamic}
import Tabs from "./tabs";
async function Panel() { ${fail} }
export default function Page() { return <Tabs panel={{ sections: [{ content: <Panel /> }] }} />; }`);
  cases.push("nested-child-prop");
  const provider = "(matrix)/client-suspense-provider";
  add(provider, "provider", '"use client"; import { Suspense } from "react"; export default function Provider({ children }) { return <Suspense>{children}</Suspense>; }');
  add(provider, "layout", 'import Provider from "./provider"; export default function Layout({ children }) { return <Provider>{children}</Provider>; }');
  add(provider, "page", `${dynamic}
async function Child() { ${fail} }
export default function Page() { return <Child />; }`);
  cases.push("client-suspense-provider");
  // A provider from a library can hide a Suspense: a Client Component that suspends on its own data (a
  // locale import, say) around the whole page. The page's client-only form has no method or action.
  const form = "(matrix)/client-suspense-form";
  add(form, "provider", `"use client";
import { Suspense, use } from "react";
function Loaded({ messages, children }) { return <div data-marker="provider" data-hello={use(messages).hello}>{children}</div>; }
export default function Provider({ children }) {
  const messages = new Promise((resolve) => setTimeout(() => resolve({ hello: "hello" }), 450));
  return <Suspense><Loaded messages={messages}>{children}</Loaded></Suspense>;
}`);
  add(form, "layout", 'import Provider from "./provider"; export default function Layout({ children }) { return <section data-marker="layout"><Provider>{children}</Provider></section>; }');
  add(form, "sign-in", `"use client";
import { useState } from "react";
export default function SignIn() {
  const [sent, setSent] = useState(false);
  return <form data-marker="form" onSubmit={(event) => { event.preventDefault(); setSent(true); }}>
    <input name="email" type="email" /><input name="password" type="password" /><button type="submit">{sent ? "sent" : "sign in"}</button>
  </form>;
}`);
  add(form, "page", `${dynamic}import SignIn from "./sign-in"; export default function Page() { return <SignIn />; }`);
  cases.push("client-suspense-form");
  // A form whose inputs are React state, under a layout's Suspense, on a page a Server Component renders.
  // It counts its mounts and renders, and FORM_CHUNK names the script it ships in.
  const typed = "(matrix)/typed-after-load";
  add(typed, "layout", 'import { Suspense } from "react"; export default function Layout({ children }) { return <Suspense><main data-marker="layout">{children}</main></Suspense>; }');
  add(typed, "group-form", `"use client";
import { useEffect, useState } from "react";
const counts = { chunk: "${formChunk}", mounts: 0, renders: 0 };
export default function GroupForm({ currency }) {
  const [name, setName] = useState("");
  const [person, setPerson] = useState("John");
  counts.renders++;
  useEffect(() => { counts.mounts++; window.__form = counts; }, []);
  return <form data-marker="form" onSubmit={(event) => event.preventDefault()}>
    <input name="name" value={name} onChange={(event) => setName(event.target.value)} />
    <input name="person" value={person} onChange={(event) => setPerson(event.target.value)} />
    <output data-state={JSON.stringify({ name, person, currency })} />
  </form>;
}`);
  add(typed, "page", `${dynamic}import GroupForm from "./group-form"; export default function Page() { return <GroupForm currency="USD" />; }`);
  cases.push("typed-after-load");
  for (const signal of Object.keys(nestedSignals)) {
    for (const kind of ["page", "layout"]) {
      for (const boundary of ["none", "error", "loading", ...(kind === "layout" ? ["ancestor"] : [])]) {
        const path = `nested-${kind}-${signal}-${boundary}`;
        const parent = `(matrix)/${path}`;
        const segment = boundary === "ancestor" ? `${parent}/child` : parent;
        boundaries(parent, boundary);
        add(segment, "not-found", missing);
        add(segment, kind, `${kind === "page" ? dynamic : ""}
import { ${signal} } from "next/navigation";
async function Child() { ${wait} ${signal}(${signal === "notFound" ? "" : '"/destination"'}); }
export default function View(${kind === "layout" ? "{ children }" : ""}) { return <main>${kind === "layout" ? "{children}" : ""}<Child /></main>; }`);
        if (kind === "layout") add(segment, "page", dynamic + page);
        cases.push(boundary === "ancestor" ? `${path}/child` : path);
      }
    }
  }
  add("(matrix)/early-throw", "loading", loading);
  add("(matrix)/early-throw", "page", `${dynamic}export default async function Page() { throw new Error("PRIVATE_FAILURE"); }`);
  cases.push("early-throw");
  for (const boundary of ["none", "ancestor"]) {
    const path = `layout-redirect-${boundary}`;
    const parent = `(matrix)/${path}`;
    const segment = boundary === "ancestor" ? `${parent}/child` : parent;
    boundaries(parent, boundary);
    add(segment, "layout", `import { redirect } from "next/navigation";
export default async function Layout() { ${wait} redirect("/destination"); }`);
    add(segment, "page", dynamic + page);
    cases.push(boundary === "ancestor" ? `${path}/child` : path);
  }
  for (const boundary of ["none", "loading"]) {
    const path = `slow-metadata-${boundary}`;
    const segment = `(matrix)/${path}`;
    boundaries(segment, boundary);
    add(segment, "page", `${dynamic}${page}
export async function generateMetadata() {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return { title: "slow metadata" };
}`);
    cases.push(path);
  }
  write("app/(matrix)/action/actions.ts", '"use server"; export async function increment(value: number, step: number) { return value + step; }');
  add("(matrix)/action", "button", `"use client";
import { useState } from "react";
export default function Button({ onIncrement }) {
  const [value, setValue] = useState("not invoked");
  return <><button onClick={async () => setValue(String(await onIncrement(39, 3)))}>Invoke action</button><output>{value}</output></>;
}`);
  add("(matrix)/action", "page", 'import Button from "./button"; import { increment } from "./actions"; export default function Page() { return <Button onIncrement={increment} />; }');
}

async function probe(side) {
  let serverLog = "";
  await withBuiltServer(dir, { framework: side, ready: "/destination", onServerLog: (text) => { serverLog += text; } }, async (origin) => {
    for (const path of cases) {
      for (const ua of path.includes("-meta-") ? ["browser", "bot"] : path === "client-suspense-form" ? ["browser", "headless"] : ["browser"]) {
        const { status, headers, body, chunks, first, end } = await request(origin, `/${path}`, {
          headers: { "user-agent": agents[ua] },
        });
        write(`responses/${side}/${path}-${ua}.html`, body);
        write(`responses/${side}/${path}-${ua}.chunks.json`, JSON.stringify(chunks));
        const markers = [...body.matchAll(/data-marker="([^"]+)"/g)].map((m) => m[1]);
        measured[side].set(`${path}:${ua}`, { status, headers, body, chunks, markers, first, end });
        console.log(JSON.stringify({
          side, path, ua, status, headers,
          markers: [...new Set(markers)], digest: /"digest"|\\?"digest\\?"|NEXT_HTTP_ERROR_FALLBACK|data-marker="error"/.test(body),
          redirect: /http-equiv="refresh"|NEXT_REDIRECT/.test(body), noindex: /name="robots" content="noindex"/.test(body),
          private: body.includes("PRIVATE_FAILURE"), title: body.match(/<title>([^<]*)<\/title>/)?.[1],
          first, end,
        }));
      }
    }
    if (useBrowser) browserResults[side] = await typedAfterLoad(origin);
    if (side === "start" && useBrowser) await checkBrowser(origin);
  });
  return serverLog;
}

/**
 * What a test or a script that waits for the window's load event finds. The script the form ships in is
 * held for 1.2 s by a proxy, so the gap between load and the form being interactive doesn't depend on the machine.
 * "after load": go to the page (which waits for load), type the name at once, then, once the form has
 * mounted, type in the other field. "before the form": the same, typing as soon as the HTML is parsed.
 */
async function typedAfterLoad(origin) {
  const { chromium } = await browserDriver();
  const client = await chromium.launch();
  const slow = await slowScripts(origin);
  const result = {};
  try {
    for (const when of ["after load", "before the form"]) {
      const context = await client.newContext({ userAgent: browser });
      const tab = await context.newPage();
      const documents = [];
      tab.on("request", (sent) => { if (sent.isNavigationRequest()) documents.push(sent.url()); });
      slow.held = 0;
      await tab.addInitScript(() => { addEventListener("load", () => { window.__load = performance.now(); }); });
      await tab.goto(`${slow.origin}/typed-after-load`, { waitUntil: when === "after load" ? "load" : "domcontentloaded" });
      const typedAt = await tab.evaluate(() => performance.now());
      const mountedAtTyping = await tab.evaluate(() => window.__form?.mounts ?? 0);
      await tab.locator('input[name="name"]').fill("Summer trip");
      await tab.waitForFunction(() => window.__form?.mounts, null, { timeout: 15_000 });
      const mountedAt = await tab.evaluate(() => performance.now());
      await tab.locator('input[name="person"]').fill("Alice");
      await tab.waitForFunction(() => JSON.parse(document.querySelector("output").dataset.state).person === "Alice");
      result[when] = await tab.evaluate(() => ({
        state: JSON.parse(document.querySelector("output").dataset.state).name,
        input: document.querySelector('input[name="name"]').value,
        load: Math.round(window.__load), mounts: window.__form.mounts, renders: window.__form.renders,
      }));
      Object.assign(result[when], { typedAt: Math.round(typedAt), mountedAt: Math.round(mountedAt), mountedAtTyping, documents: documents.length, held: slow.held });
      await context.close();
    }
  } finally {
    await client.close();
    await new Promise((done) => slow.server.close(done));
  }
  return result;
}

/** The server at `origin` through a proxy that holds the script the form ships in for 1.2 s. */
async function slowScripts(origin) {
  const slow = { held: 0 };
  slow.server = createHttpServer(async (incoming, outgoing) => {
    try {
      const response = await fetch(new URL(incoming.url, origin), { headers: { ...incoming.headers, "accept-encoding": "identity" }, redirect: "manual" });
      const body = Buffer.from(await response.arrayBuffer());
      if (/\.js(\?|$)/.test(incoming.url) && body.includes(formChunk)) {
        slow.held++;
        await new Promise((done) => setTimeout(done, 1200));
      }
      const headers = Object.fromEntries([...response.headers].filter(([name]) => !["content-encoding", "content-length", "transfer-encoding", "connection"].includes(name)));
      outgoing.writeHead(response.status, headers).end(body);
    } catch {
      outgoing.destroy();
    }
  });
  await new Promise((done) => slow.server.listen(0, "127.0.0.1", done));
  slow.origin = `http://127.0.0.1:${slow.server.address().port}`;
  return slow;
}

async function checkBrowser(origin) {
  const { chromium } = await browserDriver();
  const client = await chromium.launch();
  try {
    const tab = await client.newPage();
    await tab.route("**/*", (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
    const posts = [];
    tab.on("response", (response) => {
      if (response.request().method() === "POST") posts.push([new URL(response.url()).pathname, response.status()]);
    });
    await tab.goto(`${origin}/action`);
    // Simulate a second Flight integration configuring the plugin slot after
    // Start has initialized the generated router; both namespaces must work.
    await tab.waitForFunction(() => typeof globalThis.__viteRscCallServer === "function");
    const passed = await tab.evaluate(async () => {
      globalThis.__viteRscCallServer = async (id) => `late callback ${id}`;
      return globalThis.__viteRscCallServer("unrelated:test", []);
    });
    assert.equal(passed, "late callback unrelated:test");
    await tab.getByRole("button", { name: "Invoke action" }).click();
    await tab.waitForFunction(() => document.querySelector("output")?.textContent === "42");
    assert.equal(posts.length, 1);
    assert.match(posts[0][0], /^\/_serverFn\//);
    assert.equal(posts[0][1], 200);
    await tab.goto(`${origin}/redirect-loading`);
    await tab.waitForURL(`${origin}/destination`);
    await tab.goto(`${origin}/missing-loading`);
    await tab.getByText("fixture not found").waitFor();
    assert.equal(await tab.getByRole("alert").count(), 0);
    for (const signal of ["redirect", "permanentRedirect"]) {
      await tab.goto(`${origin}/nested-page-${signal}-loading`);
      await tab.waitForURL(`${origin}/destination`);
    }
    await tab.goto(`${origin}/nested-page-notFound-loading`);
    await tab.getByText("fixture not found").waitFor();
    for (const signal of ["redirect", "permanentRedirect"]) {
      await tab.goto(`${origin}/nested-layout-${signal}-ancestor/child`);
      await tab.waitForURL(`${origin}/destination`);
    }
    await tab.goto(`${origin}/nested-layout-notFound-ancestor/child`);
    // The fixture's custom not-found sits beside the throwing layout. It
    // cannot catch that layout's own failure, so this streamed case is default.
    // Next 16.4.6 renders both headings on this streamed path, not Start's generic text.
    await tab.getByRole("heading", { level: 1, name: "404", exact: true }).waitFor();
    await tab.getByRole("heading", { level: 2, name: "This page could not be found.", exact: true }).waitFor();
    console.log("Chromium: late Flight callback chained; positional action 39 + 3 = 42; streamed redirect and not-found rendered");
  } finally {
    await client.close();
  }
}

function assertResponses(side, log) {
  const get = (path, ua = "browser") => {
    const result = measured[side].get(`${path}:${ua}`);
    assert.ok(result, `${side}: ${path}:${ua}`);
    return result;
  };
  const status = (path, expected, ua) => assert.equal(get(path, ua).status, expected, `${side}: ${path}:${ua ?? "browser"}`);
  for (const path of ["root-error", "root-global-error", "template-error", "page-none", "page-error", "sync-none", "sync-error", "layout-none", "layout-error", "layout-loading", "layout-both"]) status(path, 500);
  for (const path of ["page-loading", "page-both", "sync-loading", "sync-both", "page-suspense", "sync-suspense", "layout-suspense", "layout-ancestor/child", "page-ancestor-suspense/child"]) status(path, 200);
  for (const [key, view] of measured[side]) {
    if (!key.includes("-meta-")) continue;
    const [path, ua] = key.split(":");
    const blocked = ua === "bot" && /-(?:none|error)$|^page-meta-suspense$/.test(path);
    status(path, blocked ? 500 : 200, ua);
    if (side === "start" && !blocked) {
      if (key === "layout-meta-ancestor-suspense/child:bot") {
        const ids = view.body.match(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/g) ?? [];
        assert.ok(ids.some((id) => log.includes(`route failure ${id} Error: PRIVATE_FAILURE`)), key);
      } else assert.match(view.body, /data-error-digest|data-marker="error"/, key);
    }
    if (ua === "browser") assert.ok(view.markers.includes("page"), `${side}: ${key} kept the page shell`);
    if (side === "next") assert.match(view.body, /digest/, key);
    if (ua === "bot" && !blocked) {
      assert.ok(view.markers.includes("loading"), `${side}: ${key} kept the fallback`);
      assert.ok(!view.markers.includes("page"), `${side}: ${key} did not render the normal page`);
    }
  }
  for (const style of ["none", "error", "loading", "both"]) {
    const streamed = style === "loading" || style === "both";
    const redirect = get(`redirect-${style}`);
    const missing = get(`missing-${style}`);
    assert.equal(redirect.status, streamed ? 200 : 307);
    assert.equal(missing.status, streamed ? 200 : 404);
    if (streamed) {
      assert.equal(redirect.headers.location, undefined);
      const trailer = side === "next" ? /http-equiv="refresh"/i : /http-equiv="refresh"[^>]*\/destination/i;
      assertStreamed(redirect, trailer, `${side}: late redirect`);
      assertStreamed(missing, /name="robots" content="noindex"/, `${side}: late not-found`);
      if (side === "start") assert.match(missing.body, /data-marker="missing"/);
    } else assert.equal(new URL(redirect.headers.location, "http://fixture.invalid").pathname, "/destination");
  }
  for (const [signal, terminalStatus] of Object.entries(nestedSignals)) {
    for (const kind of ["page", "layout"]) {
      for (const boundary of ["none", "error", "loading", ...(kind === "layout" ? ["ancestor"] : [])]) {
        const path = `nested-${kind}-${signal}-${boundary}${boundary === "ancestor" ? "/child" : ""}`;
        const streamed = kind === "page" ? boundary === "loading" : boundary === "ancestor";
        const response = get(path);
        status(path, streamed ? 200 : terminalStatus);
        if (streamed) {
          assert.equal(response.headers.location, undefined, `${side}: ${path}`);
          assertStreamed(response, signal === "notFound" ? /name="robots" content="noindex"/ : /http-equiv="refresh"/i, `${side}: ${path}`);
        } else if (signal !== "notFound") {
          assert.equal(new URL(response.headers.location, "http://fixture.invalid").pathname, "/destination", `${side}: ${path}`);
        }
      }
    }
  }
  const delayed = get("page-both");
  assertStreamed(delayed, side === "next" ? /(?:\$RX\(|digest)/ : /data-marker="error"/, `${side}: late error`);
  if (side === "start") {
    const digest = delayed.body.match(/data-marker="error">([a-f0-9-]+)</)?.[1];
    assert.ok(digest, "the app's error boundary received a digest");
    assert.ok(log.includes(`route failure ${digest} Error: PRIVATE_FAILURE`), "digest identifies the original server error");
  }
  for (const [key, response] of measured[side]) {
    assert.ok(!response.body.includes("PRIVATE_FAILURE"), `${side} leaked private error for ${key}`);
    if (response.status !== 307 && response.status !== 308) assert.match(response.headers["content-type"], /^text\/html/, `${side}: ${key}`);
  }
  assert.match(get("healthy-meta").body, /<title>fixture title<\/title>/);
  for (const boundary of ["none", "error", "loading"]) {
    status(`nested-child-${boundary}`, boundary === "loading" ? 200 : 500);
    // Known Start HTML-renderer gap, distinct from server component Flight errors.
    status(`client-ssr-${boundary}`, boundary === "loading" || side === "start" ? 200 : 500);
  }
  status("nested-child-sibling-suspense", 500);
  for (const path of ["nested-child-map", "nested-child-prop", "nested-layout-error-child"]) status(path, 500);
  status("client-suspense-provider", side === "next" ? 200 : 500);
  if (side === "start") {
    const digest = get("nested-child-error").body.match(/data-marker="error">([a-f0-9-]+)</)?.[1];
    assert.ok(digest, "the nested Flight error reached the route boundary with a safe digest");
    assert.ok(log.includes(`route failure ${digest}`), "nested Flight error digest is logged");
  }
  // What a browser with JavaScript off gets: both send the shell at once and the form later, in a section
  // that stays hidden until an inline script reveals it. Start holds the whole page for the agents its
  // renderer takes for crawlers (headless Chromium among them) and sends the form in place, visible, where
  // Next.js streams to them as to a browser: the one difference, and why a JS-off replay has to send a
  // browser's User-Agent.
  for (const ua of ["browser", "headless"]) {
    const view = get("client-suspense-form", ua);
    const key = `${side}: client-suspense-form:${ua}`;
    status("client-suspense-form", 200, ua);
    const at = view.body.indexOf('data-marker="form"');
    assert.ok(at > 0, `${key} has the form`);
    assert.doesNotMatch(view.body, /<form[^>]*\s(?:method|action)=/, `${key}: the form has no method or action`);
    const lateSection = view.body.slice(0, at).includes('<div hidden id="S:');
    const formChunk = view.chunks.findIndex(({ text }) => text.includes('data-marker="form"'));
    const shellChunk = view.chunks.findIndex(({ text }) => text.includes('data-marker="layout"'));
    if (side === "start" && ua === "headless") {
      assert.ok(!lateSection && formChunk === shellChunk, `${key}: the form is in place in the first HTML`);
      assert.ok(view.first >= 350, `${key}: the response waits for the provider`);
    } else {
      assert.ok(lateSection && formChunk > shellChunk, `${key}: the form arrives after the shell, hidden until a script reveals it`);
      assert.match(view.body.slice(at), /\$RC\(/, `${key}: revealed by an inline script`);
      assert.ok(view.first < 350, `${key}: the shell doesn't wait for the provider`);
    }
  }
  // Known difference, measured in a browser (--browser). The form never mounts twice and nothing navigates
  // on either side, and what is typed before the form is interactive is lost on both. What differs is
  // when the window's load event fires: Next.js lists the page's chunks as scripts of the document, so load
  // waits for them and what is typed right after load is kept; the migrated document's entry imports them
  // after load has fired, so the same typing lands before the form is interactive and is lost.
  if (browserResults[side]) {
    const { "after load": afterLoad, "before the form": early } = browserResults[side];
    console.log(JSON.stringify({ side, typedAfterLoad: browserResults[side] }));
    for (const view of [afterLoad, early]) {
      assert.equal(view.held, 1, `${side}: one script holds the form`);
      assert.equal(view.mounts, 1, `${side}: the form mounts once`);
      assert.equal(view.documents, 1, `${side}: one document, no navigation`);
    }
    assert.equal(early.mountedAtTyping, 0, `${side}: typed before the form was interactive`);
    assert.equal(early.state, "", `${side}: what is typed before the form is interactive is lost`);
    if (side === "next") {
      assert.ok(afterLoad.load >= 1200, `next: load waits for the form's script (${afterLoad.load} ms)`);
      assert.equal(afterLoad.state, "Summer trip", "next: what is typed right after load is kept");
    } else {
      assert.ok(afterLoad.load < 1200 && afterLoad.mountedAt >= 1200, `start: load fires before the form's script arrives (${afterLoad.load} ms, mounted at ${afterLoad.mountedAt} ms)`);
      assert.equal(afterLoad.state, "", "start: what is typed right after load is lost");
    }
  }
  status("nested-child-slow", 200);
  assert.match(get("nested-child-slow").body, /data-marker="slow-child"/);
  assert.ok(get("nested-child-slow").first >= 350, `${side}: unbounded slow child blocks the shell`);
  status("early-throw", 200);
  assert.equal(get("early-throw").markers.includes("loading"), side === "next", `${side}: synchronous rejection before the first await`);
  status("layout-redirect-none", 307);
  status("layout-redirect-ancestor/child", side === "next" ? 200 : 307);
  const layoutRedirect = get("layout-redirect-ancestor/child");
  if (side === "next") assert.match(layoutRedirect.body, /http-equiv="refresh"/i);
  else assert.match(layoutRedirect.headers.location, /\/destination/);
  for (const boundary of ["none", "loading"]) {
    const response = get(`slow-metadata-${boundary}`);
    assert.equal(response.status, 200);
    assert.match(response.body, /<title>slow metadata<\/title>/);
    assert.ok(response.end >= 1300, `${side}: waited for the slow title`);
    assert.ok(side === "next" ? response.end - response.first >= 900 : response.first >= 1300, `${side}: metadata TTFB`);
  }
}

function installBrowser() {
  if (!useBrowser || externalBrowser) return;
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(dir, "browsers");
  run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
}

function browserDriver() {
  return import(pathToFileURL(externalBrowser ? resolve(process.env.PLAYWRIGHT_MODULE) : resolve(dir, "node_modules/playwright/index.mjs")).href);
}

function assertStreamed(response, trailer, message) {
  assert.equal(response.headers["transfer-encoding"], "chunked", message);
  const loading = response.chunks.findIndex(({ text }) => text.includes('data-marker="loading"'));
  const late = response.chunks.findIndex(({ text }, i) => i > loading && trailer.test(text));
  assert.ok(loading >= 0 && late > loading, `${message}: loading HTML arrived before a separate terminal chunk`);
}

try {
  fixture();
  if (stage === "next" || stage === "both") {
    buildNext(dir);
    installBrowser();
    assertResponses("next", await probe("next"));
  }
  if (stage === "start" || stage === "both") {
    buildMigrated(dir);
    installBrowser();
    assertResponses("start", await probe("start"));
  }
  if (stage === "both") {
    const knownStatusGaps = new Set(["client-ssr-none:browser", "client-ssr-error:browser", "layout-redirect-ancestor/child:browser", "client-suspense-provider:browser"]);
    for (const [key, { status }] of measured.next) {
      if (!knownStatusGaps.has(key)) assert.equal(measured.start.get(key)?.status, status, key);
    }
  }
  console.log("Production response assertions passed");
} finally {
  if (!inputs[1]) rmSync(dir, { recursive: true, force: true });
}

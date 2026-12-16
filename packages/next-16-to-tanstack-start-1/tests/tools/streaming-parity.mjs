// Real production Next and migrated Start, one build per side. The CLI can be
// overridden to replay against the exact published binary used in the battle.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, buildMigrated, request, run, withBuiltServer } from "./built-fixture.mjs";

const inputs = process.argv.slice(2).filter((arg) => arg !== "--browser");
const useBrowser = process.argv.includes("--browser");
const stage = inputs[0] ?? "both";
assert.ok(["next", "start", "both"].includes(stage), "choose next, start, or both");
const dir = inputs[1] ? resolve(inputs[1]) : mkdtempSync(resolve(".model-test-streaming-"));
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
const cases = [];
const dynamic = 'export const dynamic = "force-dynamic";\n';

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
      ...(useBrowser ? { playwright: "1.65.1" } : {}),
    },
  }));
  write(".gitignore", "node_modules/\n.next/\n.output/\n");
  // One root layout: the migration stops on Next.js's multiple root layouts (d68566f3), since Start
  // renders one document. The (root-error) group keeps its error boundary beside its pages.
  write("app/layout.jsx", document);
  add("(root-error)", "error", error);
  add("(root-error)/root-error", "page", `${dynamic}export default async function Page() { ${fail} }`);
  cases.push("root-error");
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
      for (const ua of path.includes("-meta-") ? ["browser", "bot"] : ["browser"]) {
        const { status, headers, body, chunks, first, end } = await request(origin, `/${path}`, {
          headers: { "user-agent": ua === "bot" ? bot : browser },
        });
        write(`responses/${side}/${path}-${ua}.html`, body);
        write(`responses/${side}/${path}-${ua}.chunks.json`, JSON.stringify(chunks));
        const markers = [...body.matchAll(/data-marker="([^"]+)"/g)].map((m) => m[1]);
        measured[side].set(`${path}:${ua}`, { status, headers, body, chunks, markers });
        console.log(JSON.stringify({
          side, path, ua, status, headers,
          markers: [...new Set(markers)], digest: /"digest"|\\?"digest\\?"|NEXT_HTTP_ERROR_FALLBACK|data-marker="error"/.test(body),
          redirect: /http-equiv="refresh"|NEXT_REDIRECT/.test(body), noindex: /name="robots" content="noindex"/.test(body),
          private: body.includes("PRIVATE_FAILURE"), title: body.match(/<title>([^<]*)<\/title>/)?.[1],
          first, end,
        }));
      }
    }
    if (side === "start" && useBrowser) await checkBrowser(origin);
  });
  return serverLog;
}

async function checkBrowser(origin) {
  const { chromium } = await import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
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
  for (const path of ["root-error", "page-none", "page-error", "sync-none", "sync-error", "layout-none", "layout-error", "layout-loading", "layout-both"]) status(path, 500);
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
  const delayed = get("page-both");
  assertStreamed(delayed, side === "next" ? /(?:\$RX\(|digest)/ : /data-marker="error"/, `${side}: late error`);
  if (side === "start") {
    const digest = delayed.body.match(/data-marker="error">([a-f0-9-]+)</)?.[1];
    assert.ok(digest, "the app's error boundary received a digest");
    assert.ok(log.includes(`route failure ${digest} Error: PRIVATE_FAILURE`), "digest identifies the original server error");
  }
  for (const [key, response] of measured[side]) {
    assert.ok(!response.body.includes("PRIVATE_FAILURE"), `${side} leaked private error for ${key}`);
    if (response.status !== 307) assert.match(response.headers["content-type"], /^text\/html/, `${side}: ${key}`);
  }
  assert.match(get("healthy-meta").body, /<title>fixture title<\/title>/);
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
    assertResponses("next", await probe("next"));
  }
  if (stage === "start" || stage === "both") {
    buildMigrated(dir);
    if (useBrowser) {
      process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(dir, "browsers");
      run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    }
    assertResponses("start", await probe("start"));
  }
  if (stage === "both") {
    for (const [key, { status }] of measured.next) assert.equal(measured.start.get(key)?.status, status, key);
  }
  console.log("Production response assertions passed");
} finally {
  if (!inputs[1]) rmSync(dir, { recursive: true, force: true });
}

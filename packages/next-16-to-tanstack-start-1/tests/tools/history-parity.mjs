// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/history-parity.mjs next|start|dev|next-dev [--base-path]
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, migrateFixture, run, withBuiltServer } from "./built-fixture.mjs";

const side = process.argv[2];
assert.ok(["next", "start", "dev", "next-dev"].includes(side));
const onNext = side.startsWith("next");
const inDev = side.endsWith("dev");
const base = process.argv.includes("--base-path") ? "/mount" : "";
assert.ok(!(base && side === "next-dev"), "use next for the basePath matrix and next-dev for the edit control");
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
const files = {
  "package.json": JSON.stringify({
    name: "history-parity", private: true, type: "module",
    dependencies: { next: "16.3.8", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0" },
  }),
  "app/layout.tsx": `export default function Layout({ children }: { children: React.ReactNode }) {
    return <html><body data-revision="original">{children}</body></html>;
  }`,
  "app/controls.tsx": `"use client";
  import Link from "next/link";
  import { usePathname, useSearchParams, useParams, useRouter } from "next/navigation";
  import { useEffect, useState } from "react";
  export function Controls() {
    const [ready, setReady] = useState(false);
    const router = useRouter();
    const pathname = usePathname(), search = useSearchParams(), params = useParams();
    useEffect(() => setReady(true), []);
    return <>
      <output id="hooks">{JSON.stringify({ pathname, search: search.toString(), params })}</output>
      <button id="ready" disabled={!ready} onClick={() => router.push(window.location.pathname + window.location.search)}>Push current</button>
      <button id="refresh" onClick={() => router.refresh()}>Refresh</button>
      <Link id="link" href="/other" prefetch={false}>Other</Link>
      <button id="chat" onClick={async () => {
        const saving = fetch("/api/save", { method: "POST" });
        window.history.pushState(null, "", "/chat/new");
        await saving;
        document.documentElement.dataset.saved = "true";
      }}>Send</button>
    </>;
  }`,
  "app/room/actions.ts": `"use server";
  import { revalidatePath } from "next/cache";
  export async function fromRoom(id: string, invalidate: boolean) {
    console.error("FIXTURE_ACTION:" + id);
    if (invalidate) revalidatePath("/room/" + id);
    return "ok:" + id;
  }`,
  "app/room/[id]/actions-panel.tsx": `"use client";
  import { useState } from "react";
  import { fromRoom } from "../actions";
  export function ActionsPanel({ id }: { id: string }) {
    const [result, setResult] = useState("");
    const run = async (invalidate: boolean) => {
      let answer: string;
      try { answer = await fromRoom(id, invalidate); }
      catch (error) { answer = "error: " + String(error); }
      document.documentElement.dataset.actionResult = answer;
      setResult(answer);
    };
    return <>
      <button id="action" onClick={() => run(false)}>Action</button>
      <button id="invalidate" onClick={() => run(true)}>Action and invalidate</button>
      <output id="action-result">{result}</output>
    </>;
  }`,
  "app/room/[id]/page.tsx": `import { Controls } from "../../controls";
  import { ActionsPanel } from "./actions-panel";
  import { cookies } from "next/headers";
  import { randomUUID } from "node:crypto";
  export default async function Room({ params, searchParams }: {
    params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }>;
  }) {
    await cookies();
    const { id } = await params;
    return <><Controls /><ActionsPanel id={id} /><p id="tree" data-render={randomUUID()}>room:{id}:{(await searchParams).q ?? ""}</p></>;
  }`,
  "app/other/page.tsx": `import { Controls } from "../controls";
  import { cookies } from "next/headers";
  import { randomUUID } from "node:crypto";
  export default async function Other() {
    await cookies();
    return <><Controls /><p id="tree" data-render={randomUUID()}>other</p></>;
  }`,
  "app/many/[...parts]/page.tsx": `import { Controls } from "../../controls";
  import { cookies } from "next/headers";
  export default async function Many() { await cookies(); return <><Controls /><p id="tree">many</p></>; }`,
  "app/guarded/layout.tsx": `import { cookies } from "next/headers";
  import { redirect } from "next/navigation";
  export default async function Guard({ children }: { children: React.ReactNode }) {
    if (!(await cookies()).has("fixture-access")) redirect("/other?denied=guarded");
    return children;
  }`,
  "app/guarded/page.tsx": `import { Controls } from "../controls";
  export default function Guarded() { return <><Controls /><p id="tree" data-protected>guarded</p></>; }`,
  "app/login/page.tsx": `import { Controls } from "../controls";
  import { cookies } from "next/headers";
  export default async function Login() { await cookies(); return <><Controls /><p id="tree">login</p></>; }`,
  "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
  export const config = { matcher: "/other" };
  export function proxy(request: NextRequest) {
    if (request.cookies.has("fixture-block-other")) return NextResponse.redirect(new URL("/login", request.url));
  }`,
  "app/not-found.tsx": `export default function Missing() { return <p id="tree">missing</p> }`,
  "app/chat/[id]/page.tsx": `import { Controls } from "../../controls";
  import { existsSync } from "node:fs";
  import { cookies } from "next/headers";
  import { notFound } from "next/navigation";
  export default async function Chat({ params }: { params: Promise<{ id: string }> }) {
    await cookies();
    const { id } = await params;
    if (id !== "draft" && !existsSync("saved.txt")) notFound();
    return <><Controls /><p id="tree">chat:{id}</p></>;
  }`,
  "app/api/save/route.ts": `import { writeFile } from "node:fs/promises";
  export async function POST() {
    await new Promise<void>(done => setTimeout(done, 600));
    await writeFile("saved.txt", "saved");
    return new Response("saved");
  }`,
};
if (base) files["next.config.mjs"] = `export default {
  basePath: ${JSON.stringify(base)},
  async headers() { return [{ source: "/other", basePath: false, headers: [{ key: "x-fixture-outside", value: "checked" }] }]; },
};\n`;
const targets = {
  another: "/other",
  sameRoute: "/room/b?q=old",
  searchOnly: "/room/a?q=new",
  hashOnly: "/room/a?q=old#anchor",
  missing: "/no-such-page",
};
const start = "/room/a?q=old";
const wait = (page) => page.waitForTimeout(inDev ? 750 : 350);
const view = (url, tree, params, appState) => {
  const parsed = new URL(url, "http://fixture.invalid");
  const pathname = (base && (parsed.pathname === base || parsed.pathname.startsWith(`${base}/`))
    ? parsed.pathname.slice(base.length) : parsed.pathname) || "/";
  return { url, tree, hooks: params === null ? null : { pathname, search: parsed.search.slice(1), params }, appState };
};
// Next.js 16.3.8 in Chromium: shallow changes only pathname/search; traversal restores that URL and
// app state, not a new tree. Reload, refresh, Link and real push evaluate the destination again.
function expectNextRows(rows) {
  const loaded = {
    another: ["other", {}], sameRoute: ["room:b:old", { id: "b" }], searchOnly: ["room:a:new", { id: "a" }],
    hashOnly: ["room:a:old", { id: "a" }], missing: ["missing", null],
  };
  for (const method of ["pushState", "replaceState"]) {
    for (const [name, url] of Object.entries(targets)) {
      const key = `${method}/${name}`;
      const [tree, params] = loaded[name];
      const shallow = { ...view(url, "room:a:old", { id: "a" }, "kept"), fetched: false };
      assert.deepEqual(rows[key], {
        shallow,
        back: { ...view(start, "room:a:old", { id: "a" }, null), fetched: false },
        forward: shallow,
        reload: { ...view(url, tree, params, "kept"), fetched: true },
      }, key);
      // An explicit push to an unmatched URL must ask the server about public files,
      // redirects and proxy rules before showing the missing page.
      assert.deepEqual(rows[`${key}/ready`], name === "hashOnly"
        ? { ...view(start, tree, params, null), fetched: false, newRender: false }
        : { ...view(url, tree, params, null), fetched: true, newRender: true }, `${key}/push`);
      // Refresh must recheck files, redirects and proxies even for a previous 404.
      assert.deepEqual(rows[`${key}/refresh`], { ...view(url, tree, params, null), fetched: true, newRender: true }, `${key}/refresh`);
      assert.deepEqual(rows[`${key}/link`], { ...view("/other", "other", {}, null), fetched: true, newRender: true }, `${key}/link`);
    }
  }
  assert.deepEqual(rows.chat, { ...view("/chat/new", "chat:draft", { id: "draft" }, null), requests: ["/api/save"] });
  assert.deepEqual(rows.chatReload, view("/chat/new", "chat:new", { id: "new" }, null));
  const encodedParams = { parts: ["a%2Fb", "c"] };
  assert.deepEqual(rows.encodedSplatBefore, view("/many/a%2Fb/c", "many", encodedParams, null));
  assert.deepEqual(rows.encodedSplat, { ...view("/other", "many", encodedParams, null), fetched: false });
  assert.deepEqual(rows.guardedShallow, { ...view("/guarded", "room:a:old", { id: "a" }, null), fetched: false });
  for (const operation of ["Reload", "Refresh", "Push"]) {
    assert.deepEqual(rows[`guarded${operation}`], { ...view("/other?denied=guarded", "other", {}, null), fetched: true });
  }
  assert.deepEqual(rows.guardedBack, { ...view(start, "room:a:old", { id: "a" }, null), fetched: false });
  assert.deepEqual(rows.guardedForward, rows.guardedShallow);
  assert.deepEqual(rows.guardedCrossBack, { ...rows.guardedShallow, fetched: !onNext });
  assert.deepEqual(rows.guardedCrossForward, { ...view("/other", "other", {}, null), fetched: !onNext });
  assert.deepEqual(rows.crossBack, { ...view("/room/b?q=old", "room:a:old", { id: "a" }, "kept"), fetched: side !== "next" });
  assert.deepEqual(rows.crossForward, { ...view("/other", "other", {}, null), fetched: side !== "next" });
}
const snapshot = (page) => page.evaluate(() => {
  const hooks = document.getElementById("hooks")?.textContent;
  return {
    url: location.pathname + location.search + location.hash,
    tree: document.getElementById("tree")?.textContent ?? "(no tree)",
    hooks: hooks ? JSON.parse(hooks) : null,
    appState: history.state?.fixture ?? null,
  };
});
const dir = mkdtempSync(join(tmpdir(), `history-parity-${side}-`));
if (process.platform === "darwin") process.env.NEXT_TO_START_LOOPBACK_ONLY = "1";
try {
  for (const [path, content] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  if (side === "next-dev") run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  else if (onNext) buildNext(dir);
  if (!onNext) {
    migrateFixture(dir);
    const file = join(dir, "src/router.tsx");
    const factory = readFileSync(file, "utf8");
    const routerReturn = /\breturn router;?/g;
    assert.equal(Array.from(factory.matchAll(routerReturn)).length, 1);
    writeFileSync(file, factory.replace(routerReturn, `
  if (typeof window !== "undefined") Object.assign(window, { fixtureInvalidate: () => router.invalidate() });
  return router;`));
    if (process.env.HISTORY_TRACE_PAGE === "1") {
      const middleware = join(dir, "src/start/next-page-request.ts");
      const source = readFileSync(middleware, "utf8");
      assert.equal(source.split("const checks = await pageChecks").length, 2);
      writeFileSync(middleware, source.replace("const checks = await pageChecks", `
    console.error("[fixture page check]", JSON.stringify({ ...serverFnMeta, hint: request.headers.get(PAGE_LOCATION_HEADER), rpc: new URL(request.url).pathname }));
    const checks = await pageChecks`));
    }
    if (side === "start") run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
    run(dir, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "--target", "es2022", "--module", "esnext",
      "--moduleResolution", "bundler", "--lib", "es2023,dom,dom.iterable", "--strict", "--skipLibCheck",
      "--noUncheckedIndexedAccess", "--exactOptionalPropertyTypes", "src/start/shallow-history.ts"]);
  }
  const browser = await chromium.launch();
  try {
    const rows = {};
    let serverLog = "";
    await withBuiltServer(dir, {
      framework: side, ready: base + start, exactNextNetwork: onNext, onServerLog: text => { serverLog += text; },
    }, async (origin) => {
      async function open(path = base + start) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        await context.route("**/*", route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
        await context.routeWebSocket("**/*", socket => new URL(socket.url()).origin === origin.replace("http:", "ws:") ? socket.connectToServer() : socket.close());
        await context.addInitScript(() => {
          window.fixtureNativeHistory = { pushState: history.pushState.bind(history), replaceState: history.replaceState.bind(history) };
          window.fixtureHistoryEvents = [];
          window.fixtureHistoryRecord = (listener, event) => window.fixtureHistoryEvents.push({
            listener, type: event.type, trusted: event.isTrusted,
            ...(event.type === "popstate" ? { state: event.state } : {}),
            history: history.state,
            navigation: window.navigation ? { available: true, state: navigation.currentEntry?.getState() } : { available: false },
          });
          window.addEventListener("popstate", event => window.fixtureHistoryRecord("early-capture", event), true);
          window.addEventListener("popstate", event => window.fixtureHistoryRecord("early-bubble", event));
          window.onpopstate = event => window.fixtureHistoryRecord("onpopstate", event);
          window.addEventListener("hashchange", event => window.fixtureHistoryRecord("hashchange", event));
          const seenGuarded = new MutationObserver(records => {
            for (const record of records) {
              for (const node of record.addedNodes) {
                if (node instanceof Element && (node.matches("[data-protected]") || node.querySelector("[data-protected]"))) {
                  window.fixtureSawProtected = true;
                }
              }
            }
          });
          seenGuarded.observe(document, { subtree: true, childList: true });
        });
        const page = await context.newPage();
        const requests = [];
        const rpc = [];
        const responses = [];
        const outsideHeaders = [];
        const trace = [];
        if (process.env.HISTORY_TRACE_PAGE === "1") {
          const requestFacts = req => ({
            method: req.method(), url: req.url(), hint: req.headers()["x-next-to-start-page"],
            serverFn: req.headers()["x-tsr-serverfn"],
          });
          page.on("request", req => trace.push({ type: "request", ...requestFacts(req) }));
          page.on("requestfailed", req => trace.push({ type: "failed", ...requestFacts(req), failure: req.failure() }));
          page.on("response", res => trace.push({ type: "response", ...requestFacts(res.request()), status: res.status() }));
          page.on("pageerror", error => trace.push({ type: "pageerror", stack: error.stack }));
          page.on("console", message => trace.push({ type: message.type(), text: message.text(), location: message.location() }));
          page.on("crash", () => trace.push({ type: "crash" }));
          await page.addInitScript(() => {
            const report = console.error;
            console.error = (...args) => report(...args.map(arg => arg instanceof Error ? arg.stack : arg));
          });
        }
        page.on("request", req => {
          const url = new URL(req.url());
          const headers = req.headers();
          if (url.pathname.includes("/_serverFn/") || headers["next-action"]) {
            rpc.push({ path: url.pathname + url.search, method: req.method(), page: headers["x-next-to-start-page"] ?? null });
          }
          if (req.resourceType() === "document" || url.searchParams.has("_rsc") || req.headers().rsc === "1" ||
              url.pathname.includes("/_serverFn/") || url.pathname === "/api/save" || headers["next-action"]) requests.push(url.pathname);
        });
        page.on("response", response => {
          const req = response.request();
          const url = new URL(req.url());
          if (req.resourceType() === "document" && url.pathname === "/other" && url.search === "?q=outside")
            outsideHeaders.push(response.headers()["x-fixture-outside"] ?? null);
          if (req.method() === "POST" || url.pathname.includes("/_serverFn/") || req.headers().rsc === "1" ||
              req.resourceType() === "document") {
            responses.push({
              path: url.pathname + url.search,
              method: req.method(),
              status: response.status(),
              location: response.headers().location?.replace(origin, "") ?? null,
            });
          }
        });
        // Dev dependency optimization can interrupt the fixture's first document load. Only retry
        // opening the control page; a failure during a measured history operation still fails the test.
        for (let attempt = 0; ; attempt++) {
          try {
            await page.goto(origin + path);
            break;
          } catch (error) {
            if (!inDev || attempt >= 2 || !/ERR_EMPTY_RESPONSE|ERR_ABORTED/.test(String(error))) throw error;
          }
        }
        await page.locator("#ready:enabled").waitFor();
        return { page, context, requests, rpc, responses, trace, outsideHeaders };
      }
      const push = (page, destination, state = null) => page.evaluate(({ destination, state }) => {
        history.pushState(state, "", destination);
      }, { destination, state });
      const traverse = async ({ page, requests }, method, path) => {
        requests.length = 0;
        await page.evaluate(method => history[method](), method);
        await page.waitForURL(origin + path);
        await wait(page);
        return { ...await snapshot(page), fetched: requests.length > 0 };
      };
      const assertUnprotected = async (page) => {
        assert.equal(await page.locator("[data-protected]").count(), 0);
        assert.equal(await page.evaluate(() => Boolean(window.fixtureSawProtected)), false);
      };
      if (side === "dev") {
        // First browser hydration can trigger dependency optimization and a Vite full reload.
        // Warm that graph in a throwaway context, before any measured history entries exist.
        const warm = await open();
        await wait(warm.page);
        await warm.context.close();
      }
      if (base) {
        const mounted = await open();
        mounted.requests.length = 0;
        const a = base + start, b = base + targets.sameRoute;
        await push(mounted.page, b, { fixture: "kept" });
        await wait(mounted.page);
        rows.basePush = { ...await snapshot(mounted.page), fetched: mounted.requests.length > 0 };
        rows.baseBack = await traverse(mounted, "back", a);
        rows.baseForward = await traverse(mounted, "forward", b);
        await mounted.page.locator("#link").evaluate(link => link.click());
        await mounted.page.waitForURL(origin + base + "/other");
        await mounted.page.waitForFunction(() => document.getElementById("tree")?.textContent === "other");
        rows.baseCrossBack = await traverse(mounted, "back", b);
        await mounted.page.reload();
        await mounted.page.locator("#ready:enabled").waitFor();
        rows.baseReload = await snapshot(mounted.page);
        await mounted.context.close();

        // Keep the host URL exact even when it is outside this app's basePath.
        const outside = "/other?q=outside";
        for (const operation of ["traverse", "reload", "refresh", "revalidate"]) {
          const probe = await open();
          probe.requests.length = probe.rpc.length = probe.responses.length = 0;
          await push(probe.page, outside, { fixture: "outside" });
          await wait(probe.page);
          rows[`outside/${operation}/push`] = { ...await snapshot(probe.page), fetched: probe.requests.length > 0 };
          if (operation === "traverse") {
            rows.outsideBack = await traverse(probe, "back", a);
            rows.outsideForward = await traverse(probe, "forward", outside);
          } else {
            const from = serverLog.length;
            await probe.page.evaluate(() => { window.fixtureBeforeOutsideLoad = true; });
            if (operation === "reload") await probe.page.reload();
            else await probe.page.locator(operation === "refresh" ? "#refresh" : "#invalidate").click();
            if (operation === "reload" || !onNext) {
              await probe.page.waitForFunction(() => !window.fixtureBeforeOutsideLoad, null, { timeout: 5000 }).catch(() => {});
            } else {
              await probe.page.waitForFunction(() => !window.fixtureBeforeOutsideLoad || document.documentElement.dataset.actionResult ||
                document.getElementById("tree")?.textContent === "missing", null, { timeout: 8000 }).catch(() => {});
            }
            await wait(probe.page);
            rows[`outside/${operation}`] = {
              ...await snapshot(probe.page),
              documentLoad: await probe.page.evaluate(() => !window.fixtureBeforeOutsideLoad),
              visible404: probe.responses.some(({ method, path, status }) => method === "GET" && path === outside && status === 404)
                || await probe.page.evaluate(() => document.body.innerText.includes("404") || document.getElementById("tree")?.textContent === "missing"),
              actionRan: serverLog.slice(from).includes("FIXTURE_ACTION:a"),
              action: await probe.page.evaluate(() => document.documentElement.dataset.actionResult ?? null),
              outsideHeaders: probe.outsideHeaders.slice(),
              rpc: probe.rpc.slice(), responses: probe.responses.slice(),
            };
            if (process.env.HISTORY_TRACE_PAGE === "1") {
              console.error(`[outside/${operation}] ${JSON.stringify(rows[`outside/${operation}`])}`);
            }
          }
          await probe.context.close();
        }

        const appState = { fixture: "collision",
          __tempLocation: { href: `${base}/other?wrong=yes`, pathname: `${base}/other`, search: "?wrong=yes", hash: "", state: {} },
          __TSR_index: 77, __TSR_key: "app-tsr-key", key: "app-key" };
        for (const method of ["pushState", "replaceState"]) {
          const probe = await open();
          probe.requests.length = probe.rpc.length = probe.responses.length = 0;
          await probe.page.evaluate(({ method, state, url }) => history[method](state, "", url), { method, state: appState, url: b });
          await wait(probe.page);
          const state = await probe.page.evaluate(() => history.state);
          assert.deepEqual(Object.fromEntries(Object.keys(appState).map(key => [key, state[key]])), appState);
          if (!onNext) assert.deepEqual(state, appState);
          const shallow = { ...await snapshot(probe.page), fetched: probe.requests.length > 0 };
          await probe.page.locator("#action").click();
          await probe.page.waitForFunction(() => document.documentElement.dataset.actionResult === "ok:a");
          rows[`state/${method}`] = { shallow, state, action: await snapshot(probe.page), rpc: probe.rpc.slice(), responses: probe.responses.slice() };
          await probe.context.close();
        }
        return;
      }
      if (side !== "next-dev") {
        for (const kind of ["path", "hash"]) {
          const probe = await open();
          const first = kind === "path" ? "/other" : start + "#first";
          const second = kind === "path" ? "/room/b?q=old" : start + "#second";
          const beforeTraversal = await probe.page.evaluate(({ first, second }) => {
            window.addEventListener("popstate", event => window.fixtureHistoryRecord("late-capture", event), true);
            window.addEventListener("popstate", event => window.fixtureHistoryRecord("late-bubble", event));
            const initial = [];
            for (const [url, name] of [[first, "first"], [second, "second"]]) {
              history.pushState({ fixture: name, key: `app-${name}`, data: [name, 1] }, "", url);
              // Classic history state and Navigation API state are different stores. Neither
              // pushState payload nor the router envelope should appear in the latter.
              initial.push(window.navigation ? { available: true, state: navigation.currentEntry?.getState() } : { available: false });
              if (window.navigation) navigation.updateCurrentEntry({ state: { navigationOnly: name } });
            }
            return initial;
          }, { first, second });
          await wait(probe.page);
          rows[`events/${kind}/newNavigationState`] = beforeTraversal;
          for (const [method, path] of [["back", first], ["forward", second]]) {
            await probe.page.evaluate(() => { window.fixtureHistoryEvents.length = 0; });
            const location = await traverse(probe, method, path);
            rows[`events/${kind}/${method}`] = {
              location,
              events: await probe.page.evaluate(() => window.fixtureHistoryEvents),
            };
          }
          await probe.context.close();
        }
      }
      if (inDev) {
        const edited = await open();
        await edited.page.evaluate(() => { window.fixtureBeforeEdit = true; });
        const file = join(dir, onNext ? "app/layout.tsx" : "src/router.tsx");
        const before = readFileSync(file, "utf8");
        const after = onNext ? before.replace('data-revision="original"', 'data-revision="edited"')
          : before + '\nif (typeof window !== "undefined") Object.assign(window, { fixtureRouterRevision: "edited" });\n';
        writeFileSync(file, after);
        await edited.page.waitForFunction(() => document.body.dataset.revision === "edited" ||
          window.fixtureRouterRevision === "edited", undefined, { timeout: 30_000 });
        await edited.page.locator("#ready:enabled").waitFor();
        rows.editReloaded = await edited.page.evaluate(() => !window.fixtureBeforeEdit);
        edited.requests.length = 0;
        await push(edited.page, "/other");
        await wait(edited.page);
        rows.editPush = { ...await snapshot(edited.page), fetched: edited.requests.length > 0 };
        rows.editBack = await traverse(edited, "back", start);
        await edited.context.close();
        if (side === "next-dev") return;
      }
      for (const method of ["pushState", "replaceState"]) {
        for (const [name, destination] of Object.entries(targets)) {
          const { page, context, requests } = await open();
          const measure = async (action) => {
            requests.length = 0;
            await action();
            await wait(page);
            return { ...(await snapshot(page)), fetched: requests.length > 0 };
          };
          const shallow = () => page.evaluate(({ method, destination }) => {
            window.history[method]({ fixture: "kept" }, "", destination);
          }, { method, destination });
          // Leave a previous entry to traverse when the update is a replacement, without loading a page.
          if (method === "replaceState") await page.evaluate(() => window.history.pushState(null, "", location.href));
          const history = { shallow: await measure(shallow) };
          history.back = await measure(() => page.evaluate(() => window.history.back()));
          history.forward = await measure(() => page.evaluate(() => window.history.forward()));
          history.reload = await measure(() => page.reload());
          rows[`${method}/${name}`] = history;
          await context.close();

          // Exercise a later router push, refresh and Link click on independent copies of that state.
          for (const id of ["ready", "refresh", "link"]) {
            const follow = await open();
            const before = await follow.page.locator("#tree").getAttribute("data-render");
            await follow.page.evaluate(({ method, destination }) => window.history[method](null, "", destination), { method, destination });
            await wait(follow.page);
            follow.requests.length = 0;
            if (id === "link") await follow.page.locator("#link").evaluate(link => link.click());
            else await follow.page.locator(`#${id}`).click();
            const followPath = id === "link" ? "/other" : id === "ready" && name === "hashOnly" ? start : destination;
            await follow.page.waitForURL(origin + followPath, { timeout: 3500 });
            const launchTree = id === "link" || name === "another" ? "other"
              : name === "missing" ? "missing" : name === "sameRoute" ? "room:b:old"
              : name === "searchOnly" ? "room:a:new" : "room:a:old";
            await follow.page.waitForFunction(({ launchTree, before, newRender }) => {
              const tree = document.getElementById("tree");
              return tree?.textContent === launchTree && (!newRender || tree.getAttribute("data-render") !== before);
            }, { launchTree, before, newRender: id !== "ready" || name !== "hashOnly" }, { timeout: 3500 }).catch(() => {});
            rows[`${method}/${name}/${id}`] = {
              ...(await snapshot(follow.page)),
              fetched: follow.requests.length > 0,
              newRender: (await follow.page.locator("#tree").count() ? await follow.page.locator("#tree").getAttribute("data-render") : null) !== before,
            };
            await follow.context.close();
          }
        }
      }
      const cross = await open();
      await cross.page.evaluate(() => window.history.pushState({ fixture: "kept" }, "", "/room/b?q=old"));
      await cross.page.locator("#link").evaluate(link => link.click());
      await cross.page.waitForURL(`${origin}/other`);
      await cross.page.locator("#tree").getByText("other").waitFor();
      cross.requests.length = 0;
      await cross.page.evaluate(() => window.history.back());
      await cross.page.waitForURL(`${origin}/room/b?q=old`);
      await wait(cross.page);
      rows.crossBack = { ...await snapshot(cross.page), fetched: cross.requests.length > 0 };
      cross.requests.length = 0;
      await cross.page.evaluate(() => window.history.forward());
      await cross.page.waitForURL(`${origin}/other`);
      await wait(cross.page);
      rows.crossForward = { ...await snapshot(cross.page), fetched: cross.requests.length > 0 };
      await cross.context.close();
      const splat = await open("/many/a%2Fb/c");
      rows.encodedSplatBefore = await snapshot(splat.page);
      splat.requests.length = 0;
      await splat.page.evaluate(() => window.history.pushState(null, "", "/other"));
      await splat.page.waitForFunction(() => document.getElementById("hooks")?.textContent?.includes('"/other"'));
      rows.encodedSplat = { ...await snapshot(splat.page), fetched: splat.requests.length > 0 };
      await splat.context.close();
      const recordRow = (name, row) => {
        rows[name] = row;
        console.error(`[history row] ${name}: ${JSON.stringify(row)}`);
      };
      for (const [name, path] of [
        ["another", targets.another], ["sameRoute", targets.sameRoute],
        ["guarded", "/guarded"], ["unmatched", "/guarded/not-served"], ["proxy", "/other"],
      ]) {
        const operations = name === "proxy" ? ["action", "revalidate"] : name === "guarded" || name === "unmatched" ? ["revalidate"]
          : ["action", "revalidate", ...(onNext ? [] : ["invalidate"])];
        for (const operation of operations) {
          const mounted = await open();
          if (name === "proxy") await mounted.context.addCookies([{ name: "fixture-block-other", value: "1", url: origin }]);
          await push(mounted.page, path);
          await wait(mounted.page);
          mounted.rpc.length = 0;
          mounted.responses.length = 0;
          const logStart = serverLog.length;
          const before = await mounted.page.evaluate(() => document.getElementById("tree")?.getAttribute("data-render"));
          // Revalidating an address with no page replaces the document, including
          // the element used to record the return value. Check the actual reply.
          const replies = [];
          const navigation = [];
          if (name === "unmatched") {
            await mounted.page.evaluate(() => { window.fixtureBeforeRevalidation = true; });
            mounted.page.on("response", response => {
              const request = response.request();
              if (request.method() === "POST") {
                navigation.push(["POST", response.status()]);
                replies.push(response.text().catch(error => error));
              }
              if (request.resourceType() === "document")
                navigation.push([request.method(), response.status(), response.url()]);
            });
          }
          if (operation === "invalidate") await mounted.page.evaluate(() => window.fixtureInvalidate());
          else {
            await mounted.page.locator(operation === "action" ? "#action" : "#invalidate").click();
            // A redirect can replace the document before the caller gets its return value.
            if (name === "unmatched") await mounted.page.waitForFunction(() =>
              !window.fixtureBeforeRevalidation && document.getElementById("tree")?.textContent === "missing", null, { timeout: 10_000 });
            else await mounted.page.waitForFunction(() => document.documentElement.dataset.actionResult ||
              document.getElementById("tree")?.textContent === "login", null, { timeout: 10_000 }).catch(() => {});
          }
          await wait(mounted.page);
          await assertUnprotected(mounted.page);
          if (name === "unmatched") {
            assert.deepEqual(serverLog.slice(logStart).match(/FIXTURE_ACTION:\S+/g), ["FIXTURE_ACTION:a"], "one action invocation");
            assert.deepEqual(navigation, [["POST", onNext ? 404 : 200], ["GET", 404, origin + path]]);
            assert.equal(replies.length, 1);
            const reply = await replies[0];
            assert.equal(typeof reply, "string", "missing action response");
            if (onNext) assert.match(reply, /^1:"ok:a"$/m);
            else {
              const result = JSON.parse(reply).p;
              const fields = result.v[result.k.indexOf("result")].p;
              assert.equal(fields.v[fields.k.indexOf("value")].s, "ok:a");
            }
          }
          recordRow(`mounted/${name}/${operation}`, {
            ...await snapshot(mounted.page),
            action: await mounted.page.evaluate(() => document.documentElement.dataset.actionResult ?? null),
            actionRan: serverLog.slice(logStart).includes("FIXTURE_ACTION:a"),
            newRender: (await mounted.page.evaluate(() => document.getElementById("tree")?.getAttribute("data-render"))) !== before,
            rpc: mounted.rpc.slice(),
            responses: mounted.responses.slice(),
          });
          if (process.env.HISTORY_TRACE_PAGE === "1" && rows[`mounted/${name}/${operation}`].tree === "(no tree)") {
            console.error(`[history diagnostics] ${name}/${operation}: ${JSON.stringify(mounted.trace)}\n${serverLog.slice(logStart)}`);
          }
          await mounted.context.close();
        }
      }
      for (const method of ["pushState", "replaceState"]) {
        for (const [name, url] of [["crossOrigin", "https://fixture.invalid/elsewhere"], ["malformed", "http://["]]) {
          const rejected = await open();
          rejected.requests.length = 0;
          const errors = await rejected.page.evaluate(({ method, url }) => {
            const capture = (call) => {
              try { call(); return null; }
              catch (error) { return { name: error.name, message: error.message }; }
            };
            return {
              native: capture(() => window.fixtureNativeHistory[method](null, "", url)),
              wrapped: capture(() => history[method](null, "", url)),
            };
          }, { method, url });
          await wait(rejected.page);
          rows[`rejected/${method}/${name}`] = { ...await snapshot(rejected.page), fetched: rejected.requests.length > 0, errors };
          await rejected.context.close();
        }
      }
      const guarded = await open();
      guarded.requests.length = 0;
      await push(guarded.page, "/guarded");
      await wait(guarded.page);
      rows.guardedShallow = { ...await snapshot(guarded.page), fetched: guarded.requests.length > 0 };
      rows.guardedBack = await traverse(guarded, "back", start);
      rows.guardedForward = await traverse(guarded, "forward", "/guarded");
      await guarded.page.locator("#link").evaluate(link => link.click());
      await guarded.page.waitForURL(origin + "/other");
      await guarded.page.waitForFunction(() => document.getElementById("tree")?.textContent === "other");
      if (process.env.HISTORY_TRACE_PAGE === "1") {
        guarded.trace.length = 0;
        await guarded.page.evaluate(() => {
          console.log("fixture after link", location.href, JSON.stringify(history.state));
          window.addEventListener("popstate", () => console.log("fixture pop", location.href, JSON.stringify(history.state)));
        });
      }
      rows.guardedCrossBack = await traverse(guarded, "back", "/guarded");
      if (process.env.HISTORY_TRACE_PAGE === "1") {
        console.error(`[history guarded cross-back] ${JSON.stringify({ result: rows.guardedCrossBack, trace: guarded.trace })}`);
      }
      rows.guardedCrossForward = await traverse(guarded, "forward", "/other");
      await assertUnprotected(guarded.page);
      await guarded.context.close();
      for (const [operation, control] of [["Reload", null], ["Refresh", "#refresh"], ["Push", "#ready"]]) {
        const denied = await open();
        await push(denied.page, "/guarded");
        await wait(denied.page);
        denied.requests.length = 0;
        if (control) await denied.page.locator(control).click();
        else await denied.page.reload();
        await denied.page.waitForURL(`${origin}/other?denied=guarded`);
        await denied.page.waitForFunction(() => document.getElementById("tree")?.textContent === "other");
        rows[`guarded${operation}`] = { ...await snapshot(denied.page), fetched: denied.requests.length > 0 };
        await assertUnprotected(denied.page);
        await denied.context.close();
      }
      const chat = await open("/chat/draft");
      chat.requests.length = 0;
      await chat.page.locator("#chat").click();
      await chat.page.waitForURL(`${origin}/chat/new`);
      await chat.page.waitForFunction(() => document.documentElement.dataset.saved === "true");
      rows.chat = { ...await snapshot(chat.page), requests: chat.requests.splice(0) };
      await chat.page.reload();
      rows.chatReload = await snapshot(chat.page);
      await chat.context.close();
    });
    const actual = JSON.stringify(rows, null, 2) + "\n";
    if (process.env.HISTORY_PARITY_REPORT) writeFileSync(process.env.HISTORY_PARITY_REPORT, actual);
    const room = { id: "a" };
    if (base) {
      assert.deepEqual(rows.basePush, { ...view(base + targets.sameRoute, "room:a:old", room, "kept"), fetched: false });
      assert.deepEqual(rows.baseBack, { ...view(base + start, "room:a:old", room, null), fetched: false });
      assert.deepEqual(rows.baseForward, rows.basePush);
      assert.deepEqual(rows.baseCrossBack, { ...rows.basePush, fetched: !onNext });
      assert.deepEqual(rows.baseReload, view(base + targets.sameRoute, "room:b:old", { id: "b" }, "kept"));
      const outside = "/other?q=outside";
      const outsideMounted = { ...view(outside, "room:a:old", room, "outside"), fetched: false };
      for (const operation of ["traverse", "reload", "refresh", "revalidate"])
        assert.deepEqual(rows[`outside/${operation}/push`], outsideMounted);
      assert.deepEqual(rows.outsideBack, { ...view(base + start, "room:a:old", room, null), fetched: false });
      assert.deepEqual(rows.outsideForward, outsideMounted);
      for (const operation of ["reload", "refresh", "revalidate"]) {
        const row = rows[`outside/${operation}`];
        assert.equal(row.url, outside);
        assert.equal(row.documentLoad, true);
        assert.equal(row.visible404, true);
        assert.ok(row.responses.some(({ method, status, path }) => method === "GET" && status === 404 && path === outside), JSON.stringify(row));
        assert.deepEqual(row.outsideHeaders, ["checked"], `${operation}: the exact URL ran the configured response rules`);
      }
      if (!onNext) {
        const row = rows["outside/revalidate"];
        assert.equal(row.actionRan, true);
        assert.equal(row.rpc[0]?.page, base + start);
        assert.equal(row.rpc[0]?.method, "POST");
      } else {
        const row = rows["outside/revalidate"];
        assert.equal(row.actionRan, true);
        assert.deepEqual(row.rpc[0], { path: outside, method: "POST", page: null });
        assert.ok(row.responses.some(({ method, status, path }) => method === "POST" && status === 404 && path === outside));
      }
      for (const method of ["pushState", "replaceState"]) {
        const row = rows[`state/${method}`];
        assert.deepEqual(row.shallow, { ...view(base + targets.sameRoute, "room:a:old", room, "collision"), fetched: false });
        assert.deepEqual(row.action, view(base + targets.sameRoute, "room:a:old", room, "collision"));
        assert.equal(row.rpc[0]?.method, "POST");
        if (!onNext) assert.equal(row.rpc[0]?.page, base + start);
      }
    } else {
      if (inDev) {
        assert.deepEqual(rows.editPush, { ...view("/other", "room:a:old", room, null), fetched: false });
        assert.deepEqual(rows.editBack, { ...view(start, "room:a:old", room, null), fetched: false });
      }
      if (side !== "next-dev") {
        expectNextRows(rows);
        for (const kind of ["path", "hash"]) {
          const [beforeBack, beforeForward] = rows[`events/${kind}/newNavigationState`];
          assert.deepEqual(beforeBack, beforeForward, "new classic history entries have no Navigation API state");
          assert.equal(beforeBack.state, undefined);
          for (const [method, name] of [["back", "first"], ["forward", "second"]]) {
            const row = rows[`events/${kind}/${method}`];
            const expected = { fixture: name, key: `app-${name}`, data: [name, 1] };
            const seen = row.events.filter(event => event.type === "popstate");
            assert.deepEqual(seen.map(event => event.listener).sort(),
              ["early-bubble", "early-capture", "late-bubble", "late-capture", "onpopstate"]);
            assert.equal(row.location.tree, "room:a:old");
            assert.equal(row.location.fetched, false);
            for (const event of row.events) {
              assert.equal(event.trusted, true);
              for (const value of event.type === "popstate" ? [event.state, event.history] : [event.history]) {
                assert.deepEqual(Object.fromEntries(Object.keys(expected).map(key => [key, value[key]])), expected);
                if (!onNext) assert.deepEqual(value, expected);
              }
              assert.equal(event.navigation.available, beforeBack.available);
              // Next can replace the classic entry as it handles popstate, clearing its separate
              // Navigation API state. Either way, it never exposes the classic history payload here.
              if (beforeBack.available && (!onNext || event.navigation.state !== undefined))
                assert.deepEqual(event.navigation.state, { navigationOnly: name });
            }
            assert.equal(row.events.filter(event => event.type === "hashchange").length, kind === "hash" ? 1 : 0);
          }
        }
        const hint = (row, destination) => row.rpc.filter(request => request.method === "GET").some(request => request.page === destination);
        for (const name of ["another", "sameRoute"]) {
          const plain = rows[`mounted/${name}/action`];
          const revalidated = rows[`mounted/${name}/revalidate`];
          for (const row of [plain, revalidated]) {
            assert.equal(row.action, "ok:a", `${name}: action ran from the mounted room`);
            assert.equal(row.actionRan, true);
            assert.equal(row.rpc[0]?.method, "POST");
            if (!onNext) assert.equal(row.rpc[0]?.page, start);
          }
          assert.deepEqual(plain.hooks, view(targets[name], "room:a:old", room, null).hooks);
          assert.equal(plain.tree, "room:a:old");
          assert.equal(plain.newRender, false);
          assert.equal(revalidated.tree, name === "another" ? "other" : "room:b:old");
          assert.equal(revalidated.newRender, true);
          if (!onNext) {
            assert.ok(hint(revalidated, targets[name]), JSON.stringify(revalidated.rpc));
            const raw = rows[`mounted/${name}/invalidate`];
            assert.deepEqual(raw.hooks, plain.hooks);
            assert.equal(raw.tree, plain.tree);
            assert.equal(raw.url, plain.url);
            assert.equal(raw.newRender, true);
            assert.ok(raw.rpc.length && raw.rpc.every(request => request.method === "GET" && request.page === start), JSON.stringify(raw.rpc));
          }
        }
        if (!onNext) {
          for (const [name, url, tree] of [
            ["guarded", "/other?denied=guarded", "other"], ["unmatched", "/guarded/not-served", "missing"],
            ["proxy", "/login", "login"],
          ]) {
            const row = rows[`mounted/${name}/revalidate`];
            assert.equal(row.rpc[0]?.page, start);
            assert.equal(row.actionRan, true);
            assert.equal(row.action, name === "unmatched" ? null : "ok:a");
            assert.equal(row.url, url);
            assert.equal(row.tree, tree);
          }
          assert.ok(hint(rows["mounted/guarded/revalidate"], "/guarded"));
          assert.ok(hint(rows["mounted/proxy/revalidate"], "/other"));
          const proxy = rows["mounted/proxy/action"];
          assert.equal(proxy.rpc[0]?.page, start);
          assert.equal(proxy.action, "ok:a");
          assert.equal(proxy.actionRan, true);
          assert.equal(proxy.tree, "room:a:old");
        } else {
          const guarded = rows["mounted/guarded/revalidate"];
          assert.equal(guarded.action, "ok:a");
          assert.equal(guarded.actionRan, true);
          assert.equal(guarded.url, "/other?denied=guarded");
          assert.equal(guarded.tree, "other");
          const missing = rows["mounted/unmatched/revalidate"];
          assert.equal(missing.actionRan, true);
          assert.equal(missing.tree, "missing");
          assert.ok(missing.responses.some(({ method, status }) => method === "POST" && status === 404));
          for (const operation of ["action", "revalidate"]) {
            const proxy = rows[`mounted/proxy/${operation}`];
            assert.equal(proxy.actionRan, true);
            assert.equal(proxy.action, "ok:a");
            assert.equal(proxy.tree, operation === "action" ? "room:a:old" : "login");
            assert.deepEqual(proxy.responses.filter(({ method }) => method === "POST"), [
              { path: "/other", method: "POST", status: 307, location: "/login" },
              { path: "/login", method: "POST", status: 200, location: null },
            ]);
          }
        }
        for (const method of ["pushState", "replaceState"]) {
          for (const name of ["crossOrigin", "malformed"]) {
            const { errors, ...after } = rows[`rejected/${method}/${name}`];
            assert.ok(errors.native && errors.wrapped);
            if (!onNext) {
              assert.deepEqual(errors.wrapped, errors.native);
              assert.deepEqual(after, { ...view(start, "room:a:old", room, null), fetched: false });
            }
          }
        }
      }
    }
    console.log(actual);
  } finally {
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

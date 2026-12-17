// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/history-parity.mjs next|start|dev|next-dev [--base-path]
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, buildMigrated, migrateFixture, run, withBuiltServer } from "./built-fixture.mjs";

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
if (base) files["next.config.mjs"] = `export default { basePath: ${JSON.stringify(base)} };\n`;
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
  const pathname = parsed.pathname.slice(base.length) || "/";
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
      // Start already knows a route is unmatched from its route tree. Unlike Next, an explicit client
      // navigation to that URL can render the same 404 without a request.
      const fetched = name !== "missing" || side === "next";
      assert.deepEqual(rows[`${key}/ready`], name === "hashOnly"
        ? { ...view(start, tree, params, null), fetched: false, newRender: false }
        : { ...view(url, tree, params, null), fetched, newRender: true }, `${key}/push`);
      assert.deepEqual(rows[`${key}/refresh`], { ...view(url, tree, params, null), fetched, newRender: true }, `${key}/refresh`);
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
const snapshot = async (page) => ({
  url: new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash,
  tree: await page.locator("#tree").textContent({ timeout: 10_000 }).catch(() => "(no tree)"),
  hooks: await page.locator("#hooks").count() ? JSON.parse(await page.locator("#hooks").textContent()) : null,
  appState: await page.evaluate(() => history.state?.fixture ?? null),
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
  else (side === "next" ? buildNext : side === "dev" ? migrateFixture : buildMigrated)(dir);
  if (!onNext) {
    run(dir, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "--target", "es2022", "--module", "esnext",
      "--moduleResolution", "bundler", "--lib", "es2023,dom,dom.iterable", "--strict", "--skipLibCheck",
      "--noUncheckedIndexedAccess", "--exactOptionalPropertyTypes", "src/start/shallow-history.ts"]);
  }
  const browser = await chromium.launch();
  try {
    const rows = {};
    await withBuiltServer(dir, { framework: side, ready: base + start, exactNextNetwork: onNext, readyTries: inDev ? 200 : 60 }, async (origin) => {
      async function open(path = base + start) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        await context.route("**/*", route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
        await context.routeWebSocket("**/*", socket => new URL(socket.url()).origin === origin.replace("http:", "ws:") ? socket.connectToServer() : socket.close());
        await context.addInitScript(() => {
          window.fixtureNativeHistory = { pushState: history.pushState.bind(history), replaceState: history.replaceState.bind(history) };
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
        page.on("request", req => {
          const url = new URL(req.url());
          const headers = req.headers();
          if (url.pathname.includes("/_serverFn/") || headers["next-action"]) {
            rpc.push({ path: url.pathname + url.search, method: req.method(), page: headers["x-next-to-start-page"] ?? null });
          }
          if (req.resourceType() === "document" || url.searchParams.has("_rsc") || req.headers().rsc === "1" ||
              url.pathname.includes("/_serverFn/") || url.pathname === "/api/save" || headers["next-action"]) requests.push(url.pathname);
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
        return { page, context, requests, rpc };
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
        rows.baseReload = await snapshot(mounted.page);
        await mounted.context.close();
        return;
      }
      if (inDev) {
        const edited = await open();
        await edited.page.evaluate(() => { window.fixtureBeforeEdit = true; });
        const file = join(dir, onNext ? "app/layout.tsx" : "src/router.tsx");
        const before = readFileSync(file, "utf8");
        const after = onNext ? before.replace('data-revision="original"', 'data-revision="edited"')
          : before + '\nif (typeof window !== "undefined") document.documentElement.dataset.routerRevision = "edited";\n';
        writeFileSync(file, after);
        await edited.page.waitForFunction(() => document.body.dataset.revision === "edited" ||
          document.documentElement.dataset.routerRevision === "edited", undefined, { timeout: 30_000 });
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
      for (const [name, path] of [["another", targets.another], ["sameRoute", targets.sameRoute]]) {
        for (const operation of ["action", "invalidate"]) {
          const mounted = await open();
          await push(mounted.page, path);
          await wait(mounted.page);
          mounted.rpc.length = 0;
          const before = await mounted.page.locator("#tree").getAttribute("data-render");
          await mounted.page.locator(`#${operation}`).click();
          const result = await mounted.page.waitForFunction(() => document.documentElement.dataset.actionResult || false);
          rows[`mounted/${name}/${operation}`] = {
            ...await snapshot(mounted.page),
            action: await result.jsonValue(),
            newRender: (await mounted.page.locator("#tree").getAttribute("data-render")) !== before,
            rpc: mounted.rpc.slice(),
          };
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
      rows.guardedCrossBack = await traverse(guarded, "back", "/guarded");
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
    } else {
      if (inDev) {
        assert.deepEqual(rows.editPush, { ...view("/other", "room:a:old", room, null), fetched: false });
        assert.deepEqual(rows.editBack, { ...view(start, "room:a:old", room, null), fetched: false });
      }
      if (side !== "next-dev") {
        expectNextRows(rows);
        for (const name of ["another", "sameRoute"]) {
          for (const operation of ["action", "invalidate"]) {
            const row = rows[`mounted/${name}/${operation}`];
            assert.equal(row.action, "ok:a", `${name}: ${operation} ran from the mounted room`);
            assert.equal(row.rpc[0]?.method, "POST");
            if (!onNext) {
              assert.deepEqual(row.hooks, view(targets[name], "room:a:old", room, null).hooks);
              assert.equal(row.tree, "room:a:old");
              assert.equal(row.url, targets[name]);
              assert.ok(row.rpc.every(request => request.page === start), JSON.stringify(row.rpc));
              assert.equal(row.newRender, operation === "invalidate");
              assert.equal(row.rpc.some(request => request.method === "GET"), operation === "invalidate");
            }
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

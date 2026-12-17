// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/history-parity.mjs next|start|dev
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, buildMigrated, migrateFixture, run, withBuiltServer } from "./built-fixture.mjs";

const side = process.argv[2];
assert.ok(["next", "start", "dev"].includes(side));
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
const files = {
  "package.json": JSON.stringify({
    name: "history-parity", private: true, type: "module",
    dependencies: { next: "16.3.8", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0" },
  }),
  "app/layout.tsx": `export default function Layout({ children }: { children: React.ReactNode }) {
    return <html><body>{children}</body></html>;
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
  "app/room/[id]/page.tsx": `import { Controls } from "../../controls";
  import { cookies } from "next/headers";
  import { randomUUID } from "node:crypto";
  export default async function Room({ params, searchParams }: {
    params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }>;
  }) {
    await cookies();
    return <><Controls /><p id="tree" data-render={randomUUID()}>room:{(await params).id}:{(await searchParams).q ?? ""}</p></>;
  }`,
  "app/other/page.tsx": `import { Controls } from "../controls";
  import { cookies } from "next/headers";
  import { randomUUID } from "node:crypto";
  export default async function Other() {
    await cookies();
    return <><Controls /><p id="tree" data-render={randomUUID()}>other</p></>;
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
const targets = {
  another: "/other",
  sameRoute: "/room/b?q=old",
  searchOnly: "/room/a?q=new",
  hashOnly: "/room/a?q=old#anchor",
  missing: "/no-such-page",
};
const start = "/room/a?q=old";
const wait = (page) => page.waitForTimeout(side === "dev" ? 750 : 350);
const view = (url, tree, params, appState) => {
  const parsed = new URL(url, "http://fixture.invalid");
  return { url, tree, hooks: params === null ? null : { pathname: parsed.pathname, search: parsed.search.slice(1), params }, appState };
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
  (side === "next" ? buildNext : side === "dev" ? migrateFixture : buildMigrated)(dir);
  if (side !== "next") {
    run(dir, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "--target", "es2022", "--module", "esnext",
      "--moduleResolution", "bundler", "--lib", "es2023,dom,dom.iterable", "--strict", "--skipLibCheck",
      "--noUncheckedIndexedAccess", "--exactOptionalPropertyTypes", "src/start/shallow-history.ts"]);
  }
  const browser = await chromium.launch();
  try {
    const rows = {};
    await withBuiltServer(dir, { framework: side, ready: start, readyTries: side === "dev" ? 200 : 60 }, async (origin) => {
      async function open(path = start) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        await context.route("**/*", route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
        await context.routeWebSocket("**/*", socket => new URL(socket.url()).origin === origin.replace("http:", "ws:") ? socket.connectToServer() : socket.close());
        const page = await context.newPage();
        const requests = [];
        page.on("request", req => {
          const url = new URL(req.url());
          if (req.resourceType() === "document" || url.searchParams.has("_rsc") || req.headers().rsc === "1" ||
              url.pathname.startsWith("/_serverFn/") || url.pathname === "/api/save") requests.push(url.pathname);
        });
        // Dev dependency optimization can interrupt the fixture's first document load. Only retry
        // opening the control page; a failure during a measured history operation still fails the test.
        for (let attempt = 0; ; attempt++) {
          try {
            await page.goto(origin + path);
            break;
          } catch (error) {
            if (side !== "dev" || attempt >= 2 || !/ERR_EMPTY_RESPONSE|ERR_ABORTED/.test(String(error))) throw error;
          }
        }
        await page.locator("#ready:enabled").waitFor();
        return { page, context, requests };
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
    expectNextRows(rows);
    console.log(actual);
  } finally {
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// Parallel route slots and intercepting routes, in a browser, on Next.js and on the migrated app:
//   node tests/tools/parallel-slots-parity.mjs next|start|both [dir]
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs uses an installed Playwright; without it the fixture
// installs its own (playwright and a Chromium shell, from the npm registry).
//
// One synthetic app, three slots beside one route group layout:
//   @modal   default + `(.)items/[id]` (an intercepting route, a server page) + `[...rest]` returning null
//   @drawer  default + a client layout + `compose` with a loading file: a slot page of its own, at a URL
//            the main tree serves too (no interception)
//   @panel   (beside a client layout one level down) default + `(..)notes/[id]`, a client page, no catch-all
// Every step records what the browser shows; `both` asserts each side against the expected record, so two
// matching failures are not parity.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, run, withBuiltServer } from "./built-fixture.mjs";

const stage = process.argv[2] ?? "both";
assert.ok(["next", "start", "both"].includes(stage), "pass next, start or both");
const kept = process.argv[3] ? resolve(process.argv[3]) : null;
const ownPlaywright = !process.env.PLAYWRIGHT_MODULE;

const dialog = `"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
export function Dialog({ id, kind, next }: { id: string; kind: string; next?: string }) {
  const router = useRouter();
  return (
    <div role="dialog" id={kind} data-id={id}>
      <p>{kind} {id}</p>
      <button id={kind + "-back"} onClick={() => router.back()}>Close</button>
      <Link id={kind + "-parent"} href="/items" prefetch={false}>Close with a link</Link>
      <button id={kind + "-replace"} onClick={() => router.replace("/items")}>Close with replace</button>
      {next ? <Link id={kind + "-next"} href={next} prefetch={false}>Next</Link> : null}
    </div>
  );
}
`;

const files = {
  "package.json": JSON.stringify({
    name: "parallel-slots-parity", private: true, type: "module",
    dependencies: { next: "16.3.8", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: {
      typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0",
      ...(ownPlaywright ? { playwright: "1.65.1" } : {}),
    },
  }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], module: "esnext", moduleResolution: "bundler",
      jsx: "preserve", strict: true, noEmit: true, skipLibCheck: true, esModuleInterop: true, isolatedModules: true,
      resolveJsonModule: true, allowJs: true, incremental: true, plugins: [{ name: "next" }],
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"],
  }),
  "components/dialog.tsx": dialog,
  "components/ready.tsx": `"use client";
import { useEffect } from "react";
export function Ready() {
  useEffect(() => { document.documentElement.dataset.ready = "true"; }, []);
  return null;
}
`,
  "components/list.tsx": `"use client";
import Link from "next/link";
import { useState } from "react";
export function List() {
  const [mounted] = useState(() => Math.random().toString(36).slice(2));
  return (
    <section id="list" data-mounted={mounted}>
      <h1>Items</h1>
      <input id="draft" defaultValue="" />
      <Link id="open-1" href="/items/1" prefetch={false}>Item 1</Link>
      <Link id="open-2" href="/items/2" prefetch={false}>Item 2</Link>
      <Link id="open-note" href="/notes/7" prefetch={false}>Note 7</Link>
      <Link id="open-compose" href="/compose" prefetch={false}>Compose</Link>
    </section>
  );
}
`,
  "app/layout.tsx": `import { Ready } from "../components/ready";
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Ready />{children}</body></html>;
}
`,
  "app/page.tsx": `import Link from "next/link";
export default function Home() {
  return <main id="home"><Link id="home-note" href="/notes/7" prefetch={false}>Note 7</Link><Link id="home-items" href="/items" prefetch={false}>Items</Link></main>;
}
`,
  "app/(shop)/layout.tsx": `export default async function ShopLayout({ children, modal, drawer }: {
  children: React.ReactNode; modal: React.ReactNode; drawer: React.ReactNode;
}) {
  return <div id="shop"><div id="children">{children}</div><div id="modal-slot">{modal}</div><div id="drawer-slot">{drawer}</div></div>;
}
`,
  "app/(shop)/@modal/default.tsx": `export default function ModalDefault() { return null; }
`,
  "app/(shop)/@modal/[...rest]/page.tsx": `export default function ModalClosed() { return null; }
`,
  "app/(shop)/@modal/(.)items/[id]/page.tsx": `import { Dialog } from "../../../../../components/dialog";
export default async function ItemModal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Dialog kind="modal" id={id} next={"/items/" + (Number(id) + 1)} />;
}
`,
  "app/(shop)/@drawer/default.tsx": `export default function DrawerDefault() { return <span id="drawer-default">no drawer</span>; }
`,
  "app/(shop)/@drawer/layout.tsx": `"use client";
import { usePathname } from "next/navigation";
export default function DrawerLayout({ children }: { children: React.ReactNode }) {
  return usePathname() === "/compose" ? <div id="drawer-layout">{children}</div> : null;
}
`,
  "app/(shop)/@drawer/compose/loading.tsx": `export default function ComposeLoading() { return <p id="drawer-loading">Loading the drawer</p>; }
`,
  "app/(shop)/@drawer/compose/page.tsx": `import { Dialog } from "../../../../components/dialog";
export default async function ComposeDrawer({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  await new Promise((done) => setTimeout(done, 1500));
  return <Dialog kind="drawer" id={(await searchParams).from ?? "none"} />;
}
`,
  "app/(shop)/compose/page.tsx": `export { default } from "../items/page";
`,
  "app/(shop)/items/layout.tsx": `"use client";
export default function ItemsLayout({ children, panel }: { children: React.ReactNode; panel: React.ReactNode }) {
  return <div id="items-layout">{children}<aside id="panel-slot">{panel}</aside></div>;
}
`,
  "app/(shop)/items/page.tsx": `import { List } from "../../../components/list";
export default function Items() { return <List />; }
`,
  "app/(shop)/items/[id]/page.tsx": `export default async function Item({ params }: { params: Promise<{ id: string }> }) {
  return <article id="full" data-id={(await params).id}>Item {(await params).id}, the full page</article>;
}
`,
  "app/(shop)/items/@panel/default.tsx": `"use client";
export default function PanelDefault() { return null; }
`,
  "app/(shop)/items/@panel/(..)notes/[id]/page.tsx": `"use client";
import { use } from "react";
import { Dialog } from "../../../../../../components/dialog";
export default function NotePanel({ params }: { params: Promise<{ id: string }> }) {
  return <Dialog kind="panel" id={use(params).id} />;
}
`,
  "app/(shop)/notes/[id]/page.tsx": `export default async function Note({ params }: { params: Promise<{ id: string }> }) {
  return <article id="full-note" data-id={(await params).id}>Note {(await params).id}, the full page</article>;
}
`,
};

/** What each step must show, on both sides. `list` is "same" when the list is the one mounted at the start. */
const expected = {
  // The modal pattern: `(.)` inside a slot with a default.
  "modal: click opens it over the list": { path: "/items/1", list: "same", draft: "kept", modal: "1", full: null },
  "modal: a link inside it goes to the next item": { path: "/items/2", list: "same", draft: "kept", modal: "2", full: null },
  "modal: back shows the first item again": { path: "/items/1", list: "same", draft: "kept", modal: "1", full: null },
  "modal: back closes it": { path: "/items", list: "same", draft: "kept", modal: null, full: null },
  "modal: forward reopens it": { path: "/items/1", list: "same", draft: "kept", modal: "1", full: null },
  "modal: its own close (router.back) closes it": { path: "/items", list: "same", draft: "kept", modal: null, full: null },
  "modal: its own close (a link to the parent) closes it": { path: "/items", list: "same", draft: "kept", modal: null, full: null },
  "modal: back after the link close reopens it": { path: "/items/2", list: "same", draft: "kept", modal: "2", full: null },
  "modal: refresh while open is the full page": { path: "/items/2", list: null, draft: null, modal: null, full: "2" },
  "modal: back after the refresh is the list": { path: "/items", list: "new", draft: "", modal: null, full: null },
  "modal: forward after the refresh is the full page": { path: "/items/2", list: null, draft: null, modal: null, full: "2" },
  "modal: a hard load is the full page": { path: "/items/1", list: null, draft: null, modal: null, full: "1" },
  // `(..)` beside a client layout, a client page, no catch-all in the slot.
  "panel: click opens it over the list": { path: "/notes/7", list: "same", draft: "kept", panel: "7", fullNote: null },
  "panel: a link to the parent leaves it open": { path: "/items", list: "same", draft: "kept", panel: "7", fullNote: null },
  "panel: back keeps it": { path: "/notes/7", list: "same", draft: "kept", panel: "7", fullNote: null },
  "panel: back again closes it": { path: "/items", list: "same", draft: "kept", panel: null, fullNote: null },
  "panel: a hard load is the full page": { path: "/notes/7", list: null, draft: null, panel: null, fullNote: "7" },
  "panel: from a page outside its folder there is no interception": { path: "/notes/7", list: null, draft: null, panel: null, fullNote: "7" },
  // A slot page of its own, at a URL the main tree serves too.
  "drawer: nothing matched is its default, outside its layout": { path: "/items", drawer: null, drawerDefault: true, drawerLayout: false },
  "drawer: click shows its loading file": { path: "/compose", loading: true },
  "drawer: then its page": { path: "/compose", list: "new", drawer: "list", drawerDefault: false, drawerLayout: true },
  "drawer: back is its default again": { path: "/items", drawer: null, drawerDefault: true, drawerLayout: false },
  "drawer: a hard load shows it too": { path: "/compose", list: "new", drawer: "direct", drawerDefault: false, drawerLayout: true },
  "drawer: its own close (router.replace) leaves it to its layout's gate": { path: "/items", drawer: null, drawerDefault: false, drawerLayout: false },
};

async function playwright(dir) {
  if (!ownPlaywright) return import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(dir, "browsers");
  run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
  return import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
}

async function observe(dir, side) {
  const { chromium } = await playwright(dir);
  const browser = await chromium.launch();
  const seen = {};
  try {
    await withBuiltServer(dir, { framework: side, ready: "/items" }, async (origin) => {
      const context = await browser.newContext({ serviceWorkers: "block" });
      await context.route("**/*", (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
      const tab = await context.newPage();
      tab.setDefaultTimeout(5_000);
      // A step that can't act (its control never showed) is logged and recorded as it stands: one missing
      // dialog fails its own steps, not the run.
      const act = (name) => async (...args) => {
        try { return await tab[name](...args); }
        catch (error) { console.error(`[${side}] ${name}(${args[0] ?? ""}): ${String(error).split("\n")[0]}`); }
      };
      const page = new Proxy(tab, {
        get: (target, name) => ["click", "fill", "waitForSelector", "goBack", "goForward"].includes(name)
          ? act(name) : typeof target[name] === "function" ? target[name].bind(target) : target[name],
      });
      page.on("pageerror", (error) => console.error(`[${side}] page error: ${error.message}`));
      let mounted = null;
      const hydrated = () => page.waitForFunction(() => document.documentElement.dataset.ready === "true");
      const load = async (path) => { await page.goto(`${origin}${path}`); await hydrated(); };
      /** Wait until the page shows `path` and `settled` holds, then record `fields` of what it shows. */
      const record = async (name, path, settled, fields, late = 400) => {
        try {
          await page.waitForURL(`${origin}${path}`, { timeout: 5_000 });
          await page.waitForFunction(settled, undefined, { timeout: 5_000 });
        } catch (error) {
          console.error(`[${side}] ${name}: did not settle (${String(error).split("\n")[0]})`);
        }
        // Let a late render land: the record is of the settled page, not of a frame on the way to it.
        if (late) await page.waitForTimeout(late);
        const shown = await page.evaluate(() => {
          const id = (selector) => document.querySelector(selector)?.getAttribute("data-id") ?? null;
          return {
            path: location.pathname,
            list: document.querySelector("#list")?.getAttribute("data-mounted") ?? null,
            draft: document.querySelector("#draft")?.value ?? null,
            modal: id("#modal"), full: id("#full"), panel: id("#panel"), fullNote: id("#full-note"), drawer: id("#drawer"),
            drawerDefault: Boolean(document.querySelector("#drawer-default")),
            drawerLayout: Boolean(document.querySelector("#drawer-layout")),
            loading: Boolean(document.querySelector("#drawer-loading")),
          };
        });
        shown.list = shown.list === null ? null : shown.list === mounted ? "same" : "new";
        seen[name] = Object.fromEntries(fields.map((field) => [field, shown[field]]));
      };
      const start = async () => {
        await load("/items");
        await page.fill("#draft", "kept");
        mounted = await page.getAttribute("#list", "data-mounted");
      };
      const has = (selector) => `Boolean(document.querySelector(${JSON.stringify(selector)}))`;
      const gone = (selector) => `!document.querySelector(${JSON.stringify(selector)})`;
      const modal = ["path", "list", "draft", "modal", "full"];
      const panel = ["path", "list", "draft", "panel", "fullNote"];
      const drawer = ["path", "drawer", "drawerDefault", "drawerLayout"];

      await start();
      await page.click("#open-1");
      await record("modal: click opens it over the list", "/items/1", has('#modal[data-id="1"]'), modal);
      await page.click("#modal-next");
      await record("modal: a link inside it goes to the next item", "/items/2", has('#modal[data-id="2"]'), modal);
      await page.goBack();
      await record("modal: back shows the first item again", "/items/1", has('#modal[data-id="1"]'), modal);
      await page.goBack();
      await record("modal: back closes it", "/items", gone("#modal"), modal);
      await page.goForward();
      await record("modal: forward reopens it", "/items/1", has('#modal[data-id="1"]'), modal);
      await page.click("#modal-back");
      await record("modal: its own close (router.back) closes it", "/items", gone("#modal"), modal);
      await page.click("#open-2");
      await page.waitForSelector('#modal[data-id="2"]');
      await page.click("#modal-parent");
      await record("modal: its own close (a link to the parent) closes it", "/items", gone("#modal"), modal);
      await page.goBack();
      await record("modal: back after the link close reopens it", "/items/2", has('#modal[data-id="2"]'), modal);
      await page.reload();
      await hydrated();
      await record("modal: refresh while open is the full page", "/items/2", has("#full"), modal);
      await page.goBack();
      await record("modal: back after the refresh is the list", "/items", has("#list"), modal);
      await page.goForward();
      await record("modal: forward after the refresh is the full page", "/items/2", has("#full"), modal);
      await load("/items/1");
      await record("modal: a hard load is the full page", "/items/1", has("#full"), modal);

      await start();
      await page.click("#open-note");
      await record("panel: click opens it over the list", "/notes/7", has('#panel[data-id="7"]'), panel);
      await page.click("#panel-parent");
      await record("panel: a link to the parent leaves it open", "/items", has("#panel"), panel);
      await page.goBack();
      await record("panel: back keeps it", "/notes/7", has("#panel"), panel);
      await page.goBack();
      await record("panel: back again closes it", "/items", gone("#panel"), panel);
      await load("/notes/7");
      await record("panel: a hard load is the full page", "/notes/7", has("#full-note"), panel);
      await load("/");
      await page.click("#home-note");
      await record("panel: from a page outside its folder there is no interception", "/notes/7", has("#full-note"), panel);

      await start();
      await record("drawer: nothing matched is its default, outside its layout", "/items", has("#list"), drawer);
      await page.click("#open-compose");
      await record("drawer: click shows its loading file", "/compose", has("#drawer-loading"), ["path", "loading"], 0);
      await record("drawer: then its page", "/compose", has("#drawer"), ["path", "list", ...drawer.slice(1)]);
      seen["drawer: then its page"].drawer = seen["drawer: then its page"].drawer === "none" ? "list" : seen["drawer: then its page"].drawer;
      await page.goBack();
      await record("drawer: back is its default again", "/items", gone("#drawer"), drawer);
      await load("/compose?from=direct");
      mounted = null;
      await record("drawer: a hard load shows it too", "/compose?from=direct", has("#drawer"), ["path", "list", ...drawer.slice(1)]);
      await page.click("#drawer-replace");
      await record("drawer: its own close (router.replace) leaves it to its layout's gate", "/items", gone("#drawer"), drawer);
      await context.close();
    });
  } finally {
    await browser.close();
  }
  return seen;
}

function fixture(dir) {
  // A kept directory from an earlier run holds a migrated app: the migration leaves that alone.
  rmSync(dir, { recursive: true, force: true });
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

function report(side, seen) {
  const wrong = Object.keys(expected).filter((name) => JSON.stringify(seen[name]) !== JSON.stringify(expected[name]));
  for (const name of Object.keys(expected)) console.log(`${wrong.includes(name) ? "FAIL" : "ok  "} ${side}  ${name}  ${JSON.stringify(seen[name])}`);
  return wrong.map((name) => `${side}: ${name}: got ${JSON.stringify(seen[name])}, expected ${JSON.stringify(expected[name])}`);
}

const root = kept ?? mkdtempSync(join(tmpdir(), "parallel-slots-parity-"));
try {
  const failures = [];
  const results = {};
  if (stage !== "start") {
    const dir = join(root, "next");
    fixture(dir);
    buildNext(dir);
    results.next = await observe(dir, "next");
    failures.push(...report("next", results.next));
  }
  if (stage !== "next") {
    const dir = join(root, "start");
    fixture(dir);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    buildMigrated(dir);
    results.start = await observe(dir, "start");
    failures.push(...report("start", results.start));
  }
  if (stage === "both") assert.deepEqual(results.start, results.next, "the migrated app shows what Next.js shows at every step");
  assert.deepEqual(failures, [], "every step shows the expected page");
  console.log(`Parallel slot browser assertions passed (${stage}; ${Object.keys(expected).length} steps)`);
} finally {
  if (!kept) rmSync(root, { recursive: true, force: true });
}

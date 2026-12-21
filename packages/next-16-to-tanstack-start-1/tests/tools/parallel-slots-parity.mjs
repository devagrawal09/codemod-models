// Parallel route slots and intercepting routes, in a browser, on Next.js and on the migrated app:
//   node tests/tools/parallel-slots-parity.mjs next|start|both [dir]
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs uses an installed Playwright; without it the fixture
// installs its own (playwright and a Chromium shell, from the npm registry).
//
// The app is tests/tools/parallel-slots-fixture.mjs: an intercepting route in a slot with a default (@modal), one a
// level down beside a client layout (@panel), a slot page of its own with a client layout and a loading file
// (@drawer), and a slot beside the root layout (@toast).
// Every step records what the browser shows; `both` asserts each side against the expected record, so two
// matching failures are not parity.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, run, withBuiltServer } from "./built-fixture.mjs";
import { slotFixture } from "./parallel-slots-fixture.mjs";

const stage = process.argv[2] ?? "both";
assert.ok(["next", "start", "both"].includes(stage), "pass next, start or both");
const kept = process.argv[3] ? resolve(process.argv[3]) : null;
const ownPlaywright = !process.env.PLAYWRIGHT_MODULE;
const files = slotFixture(ownPlaywright ? { playwright: "1.65.1" } : {});

/**
 * What each step must show, on both sides. `list` is "same" when the list is the one mounted at the start, and
 * `hooks` is what the open dialog reads: usePathname() + "?" + useSearchParams() and useParams() (`rest` is the
 * catch-all of @modal's own page, which the slot keeps showing under another slot's intercepting route).
 */
const expected = {
  // The modal pattern: `(.)` inside a slot with a default.
  "modal: click opens it over the list": { path: "/items/1", list: "same", draft: "kept", modal: "1", full: null, hooks: '/items/1? {"id":"1"}' },
  "modal: a link inside it goes to the next item": { path: "/items/2", list: "same", draft: "kept", modal: "2", full: null, hooks: '/items/2? {"id":"2"}' },
  "modal: back shows the first item again": { path: "/items/1", list: "same", draft: "kept", modal: "1", full: null, hooks: '/items/1? {"id":"1"}' },
  "modal: back closes it": { path: "/items", list: "same", draft: "kept", modal: null, full: null, hooks: null },
  "modal: forward reopens it": { path: "/items/1", list: "same", draft: "kept", modal: "1", full: null, hooks: '/items/1? {"id":"1"}' },
  "modal: its own close (router.back) closes it": { path: "/items", list: "same", draft: "kept", modal: null, full: null, hooks: null },
  "modal: its own close (a link to the parent) closes it": { path: "/items", list: "same", draft: "kept", modal: null, full: null, hooks: null },
  "modal: back after the link close reopens it": { path: "/items/2", list: "same", draft: "kept", modal: "2", full: null, hooks: '/items/2? {"id":"2"}' },
  "modal: refresh while open is the full page": { path: "/items/2", list: null, draft: null, modal: null, full: "2", hooks: null },
  "modal: back after the refresh is the list": { path: "/items", list: "new", draft: "", modal: null, full: null, hooks: null },
  "modal: forward after the refresh is the full page": { path: "/items/2", list: null, draft: null, modal: null, full: "2", hooks: null },
  "modal: a hard load is the full page": { path: "/items/1", list: null, draft: null, modal: null, full: "1", hooks: null },
  // An intercepting route with a loading file. Its page renders at once and hands slow data to a Client Component
  // as a promise: the dialog shows before that data (`early`), then the data. With `?wait=` the page itself is
  // slow, and the loading file's own Escape, button and the browser's Back close it before the page arrives;
  // the page arriving later doesn't reopen it.
  // The page is there in a few ms: its loading file never shows, and nothing holds the dialog back (the slot
  // once showed the loading file first, and React then kept the dialog for 300 ms after it).
  "report: the dialog shows before its slow data": { path: "/reports/new", report: "new", early: true, loadingShown: false, quick: true },
  "report: then its slow data": { path: "/reports/new", report: "new", late: true },
  "report: Escape closes it": { path: "/items", list: "same", draft: "kept", report: null, loading: false },
  "report: Escape while its page loads closes it": { path: "/items", list: "same", draft: "kept", report: null, loading: false },
  "report: opened again, its page loads again": { path: "/reports/new", report: null, loading: true },
  "report: its loading file's button closes it while its page loads": { path: "/items", list: "same", draft: "kept", report: null, loading: false },
  "report: back while its page loads closes it": { path: "/items", list: "same", draft: "kept", report: null, loading: false },
  "report: forward after that shows the page": { path: "/reports/new", list: "same", draft: "kept", report: "new", loading: false },
  // Over a page that takes 1.5 s to render: the dialog is there in under a second.
  "report: it doesn't wait for the page under it": { path: "/reports/new", list: "same", draft: "kept", report: "new", quick: true },
  // `(..)` beside a client layout, a client page, no catch-all in the slot.
  "panel: click opens it over the list": { path: "/notes/7", list: "same", draft: "kept", panel: "7", fullNote: null, hooks: '/notes/7? {"id":"7","rest":["items"]}' },
  "panel: a link to the parent leaves it open": { path: "/items", list: "same", draft: "kept", panel: "7", fullNote: null, hooks: '/items? {"id":"7","rest":["items"]}' },
  "panel: back keeps it": { path: "/notes/7", list: "same", draft: "kept", panel: "7", fullNote: null, hooks: '/notes/7? {"id":"7","rest":["items"]}' },
  "panel: back again closes it": { path: "/items", list: "same", draft: "kept", panel: null, fullNote: null, hooks: null },
  "panel: a hard load is the full page": { path: "/notes/7", list: null, draft: null, panel: null, fullNote: "7", hooks: null },
  "panel: from a page outside its folder there is no interception": { path: "/notes/7", list: null, draft: null, panel: null, fullNote: "7", hooks: null },
  // A slot page of its own, at a URL the main tree serves too.
  "drawer: nothing matched is its default, outside its layout": { path: "/items", drawer: null, drawerDefault: true, drawerLayout: false, hooks: null },
  "drawer: click shows its loading file": { path: "/compose", loading: true },
  "drawer: then its page": { path: "/compose", list: "new", drawer: "list", drawerDefault: false, drawerLayout: true, hooks: '/compose? {"rest":["compose"]}' },
  "drawer: back is its default again": { path: "/items", drawer: null, drawerDefault: true, drawerLayout: false, hooks: null },
  "drawer: a hard load shows it too": { path: "/compose", list: "new", drawer: "direct", drawerDefault: false, drawerLayout: true, hooks: '/compose?from=direct {"rest":["compose"]}' },
  "drawer: its own close (router.replace) leaves it to its layout's gate": { path: "/items", drawer: null, drawerDefault: false, drawerLayout: false, hooks: null },
  // A slot beside the root layout.
  "root slot: a load of a URL it doesn't serve shows its default": { path: "/", toast: "default" },
  "root slot: a link to a URL it serves shows its page": { path: "/items", toast: "items" },
  "root slot: an intercepting route in another slot leaves it": { path: "/items/1", toast: "items", modal: "1" },
  "root slot: a load of the URL it serves shows its page": { path: "/items", toast: "items" },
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
            report: id("#report"), late: Boolean(document.querySelector("#report-late")),
            toast: id("#toast"), modal: id("#modal"), full: id("#full"), panel: id("#panel"), fullNote: id("#full-note"), drawer: id("#drawer"),
            hooks: document.querySelector("[role=dialog]")?.getAttribute("data-hooks") ?? null,
            drawerDefault: Boolean(document.querySelector("#drawer-default")),
            drawerLayout: Boolean(document.querySelector("#drawer-layout")),
            loading: Boolean(document.querySelector("#drawer-loading, #report-loading")),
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
      const modal = ["path", "list", "draft", "modal", "full", "hooks"];
      const panel = ["path", "list", "draft", "panel", "fullNote", "hooks"];
      const drawer = ["path", "drawer", "drawerDefault", "drawerLayout", "hooks"];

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

      const report = ["path", "list", "draft", "report", "loading"];
      await start();
      // Timed in the page, from the click to the first frame with the dialog.
      await page.evaluate(() => {
        const marks = window.__report = { loadingShown: false };
        new MutationObserver(() => {
          if (document.querySelector("#report-loading")) marks.loadingShown = true;
          if (document.querySelector("#report")) marks.dialog ??= performance.now();
        }).observe(document.documentElement, { childList: true, subtree: true });
        document.querySelector("#open-report").addEventListener("click", () => { marks.click = performance.now(); }, true);
      });
      await page.click("#open-report");
      await page.waitForSelector("#report");
      // Read in the same turn the dialog is first seen in: its slow data is 2 s away.
      seen["report: the dialog shows before its slow data"] = await page.evaluate(() => ({
        path: location.pathname, report: document.querySelector("#report")?.getAttribute("data-id") ?? null,
        early: Boolean(document.querySelector("#report-waiting")) && !document.querySelector("#report-late"),
        loadingShown: window.__report.loadingShown, quick: window.__report.dialog - window.__report.click < 250,
      }));
      await record("report: then its slow data", "/reports/new", has("#report-late"), ["path", "report", "late"]);
      await page.keyboard.press("Escape");
      await record("report: Escape closes it", "/items", gone("#report"), report);
      // Each close is recorded 3 s later: the page arrives 2.5 s after the click.
      await page.click("#open-slow-report");
      await page.waitForSelector("#report-loading");
      await page.keyboard.press("Escape");
      await record("report: Escape while its page loads closes it", "/items", gone("#report-loading"), report, 3_000);
      await page.click("#open-slow-report");
      await record("report: opened again, its page loads again", "/reports/new?wait=2500", has("#report-loading"), ["path", "report", "loading"], 0);
      await page.click("#report-loading-close");
      await record("report: its loading file's button closes it while its page loads", "/items", gone("#report-loading"), report, 3_000);
      await page.click("#open-slow-report");
      await page.waitForSelector("#report-loading");
      await page.goBack();
      await record("report: back while its page loads closes it", "/items", gone("#report-loading"), report, 3_000);
      await page.goForward();
      await record("report: forward after that shows the page", "/reports/new?wait=2500", has("#report"), report);
      await load("/slow");
      await page.fill("#draft", "kept");
      mounted = await page.getAttribute("#list", "data-mounted");
      const clicked = Date.now();
      await page.click("#open-report");
      await page.waitForSelector("#report");
      const quick = Date.now() - clicked < 1_000;
      await record("report: it doesn't wait for the page under it", "/reports/new", has("#report"), ["path", "list", "draft", "report"], 0);
      seen["report: it doesn't wait for the page under it"].quick = quick;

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

      await load("/");
      await record("root slot: a load of a URL it doesn't serve shows its default", "/", has("#toast"), ["path", "toast"]);
      await page.click("#home-items");
      await record("root slot: a link to a URL it serves shows its page", "/items", has('#toast[data-id="items"]'), ["path", "toast"]);
      await page.click("#open-1");
      await record("root slot: an intercepting route in another slot leaves it", "/items/1", has("#modal"), ["path", "toast", "modal"]);
      await load("/items");
      await record("root slot: a load of the URL it serves shows its page", "/items", has("#toast"), ["path", "toast"]);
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

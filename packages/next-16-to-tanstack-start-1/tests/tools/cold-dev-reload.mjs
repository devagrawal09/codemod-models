// A cold `vite dev` (no node_modules/.vite) must not reload the page under the user. Vite pre-bundles the
// dependencies its scan of the app finds before it serves. One that is registered with its optimizer later
// is bundled then, and when that changes a bundle the page already runs, Vite logs "optimized dependencies
// changed. reloading" and reloads the document: typed input and client state are gone. `next dev` never
// does that.
//
// Resolving a package from a plugin registers it, whether or not the browser will ever import it. The dev
// server's map of which pages include each server action (src/start/server-function-pages.ts) reads every
// module's imports, and resolved the ones TypeScript erases too (`import { type Shape } from "pkg"`, or a name
// used only as a type): Vite's scan, which compiles the module, never saw those.
//
// The fixture forces that by structure, not timing. A CommonJS package has four entries: the home page's
// Client Component imports `early`, and a Client Component only the /late page renders imports `late` (which
// the scan finds) and, for a type only, `shapes`. `early` and `shapes` require the same module, which sits
// inside `early`'s bundle until `shapes` is bundled too: then it moves to a shared chunk and `early`'s
// bundle changes. The /late page also imports a CommonJS package on the server only.
//
// In a real browser, on a cold dev server of each framework: load /, type into a controlled input of the
// layout, follow a link to /late, and check that the document never reloaded.
// usage: node tests/tools/cold-dev-reload.mjs [next|start|both] [dir] [--runs=N] [--report]
// --runs: that many cold sessions per side. --report: print what each saw without asserting.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { migrateFixture, run, withBuiltServer } from "./built-fixture.mjs";

const inputs = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const runs = Number(process.argv.find((arg) => arg.startsWith("--runs="))?.slice(7) ?? 1);
const reportOnly = process.argv.includes("--report");
const stage = inputs[0] ?? "both";
assert.ok(["next", "start", "both"].includes(stage), "choose next, start, or both");
const dir = inputs[1] ? resolve(inputs[1]) : mkdtempSync(resolve(tmpdir(), "model-test-cold-dev-"));
assert.ok(!existsSync(resolve(dir, "src/start/migration.json")), "use a fresh fixture directory");
const RELOADING = "optimized dependencies changed. reloading";

function write(path, contents) {
  const dest = resolve(dir, path);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, contents);
}

function fixture() {
  write("package.json", JSON.stringify({
    name: "cold-dev-reload", private: true, type: "module",
    scripts: { build: "next build", start: "next start" },
    dependencies: {
      next: "16.4.6", react: "19.2.0", "react-dom": "19.2.0",
      "widget-kit": "file:./vendor/widget-kit-1.0.0.tgz", "server-tool": "file:./vendor/server-tool-1.0.0.tgz",
    },
    devDependencies: { typescript: "5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0", playwright: "1.65.1" },
  }));
  write(".gitignore", "node_modules/\n.next/\n.output/\nbrowsers/\n");
  write("vendor/widget-kit/package.json", JSON.stringify({
    name: "widget-kit", version: "1.0.0", exports: { "./early": "./early.js", "./late": "./late.js", "./shapes": "./shapes.js" },
  }));
  write("vendor/widget-kit/common.js", 'exports.label = function label(name) { return "widget " + name; };\n');
  write("vendor/widget-kit/palette.js", 'exports.colour = function colour(name) { return name + " in blue"; };\n');
  write("vendor/widget-kit/early.js", 'const { label } = require("./common.js");\nconst { colour } = require("./palette.js");\nexports.early = colour(label("early"));\n');
  write("vendor/widget-kit/shapes.js", 'const { colour } = require("./palette.js");\nexports.square = colour("square");\n');
  write("vendor/widget-kit/shapes.d.ts", "export interface Shape { sides: number }\nexport declare const square: string;\n");
  write("vendor/widget-kit/late.js", 'const { label } = require("./common.js");\nexports.late = label("late");\n');
  write("vendor/server-tool/package.json", JSON.stringify({ name: "server-tool", version: "1.0.0", main: "index.js" }));
  write("vendor/server-tool/index.js", 'module.exports = { tool: function tool() { return "server tool"; } };\n');
  write("app/layout.jsx", `import Link from "next/link";
import Note from "./note";
export default function Layout({ children }) {
  return <html><body><nav><Link href="/">home</Link> <Link href="/late">late</Link></nav><Note />{children}</body></html>;
}
`);
  write("app/note.jsx", `"use client";
import { useEffect, useState } from "react";
export default function Note() {
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <label>note <input name="note" data-ready={ready ? "yes" : "no"} value={note} onChange={(event) => setNote(event.target.value)} /><output data-note={note} /></label>;
}
`);
  write("app/early.jsx", `"use client";
import { early } from "widget-kit/early";
export default function Early() { return <p data-marker="early">{early}</p>; }
`);
  write("app/page.jsx", `import Early from "./early";
export default function Page() { return <main><h1>home</h1><Early /></main>; }
`);
  // The type import is erased by TypeScript (and by Next.js's compiler): nothing loads widget-kit/shapes.
  write("app/late/late.tsx", `"use client";
import { useEffect, useState } from "react";
// @ts-ignore The fixture's package has no types for this entry.
import { late } from "widget-kit/late";
import { type Shape } from "widget-kit/shapes";
export const sides = (shape: Shape) => shape.sides;
export default function Late() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <p data-marker="late" data-mounted={mounted ? "yes" : "no"}>{late}</p>;
}
`);
  write("app/late/page.jsx", `import serverTool from "server-tool";
import Late from "./late";
export const dynamic = "force-dynamic";
export default function Page() { return <main><h1>late</h1><p data-marker="server">{serverTool.tool()}</p><Late /></main>; }
`);
}

/** Load /, type, follow the link to /late; what a user would have seen of a reload. */
async function session(side) {
  // No dependency cache: the first start after an install, or after a dependency changed.
  rmSync(resolve(dir, side === "next" ? ".next" : "node_modules/.vite"), { recursive: true, force: true });
  let log = "";
  const started = performance.now();
  return withBuiltServer(dir, { framework: side === "next" ? "next-dev" : "dev", readyTimeout: 180_000, onServerLog: (text) => { log += text; }, onServerOutput: (text) => { log += text; } }, async (origin, { firstResponse }) => {
    const firstPage = Math.round(performance.now() - started);
    assert.equal(firstResponse.status, 200, `${side}: / answered ${firstResponse.status}`);
    const { chromium } = await import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
    const client = await chromium.launch();
    try {
      const tab = await client.newPage();
      const documents = [];
      tab.on("request", (sent) => { if (sent.isNavigationRequest() && sent.frame() === tab.mainFrame()) documents.push(new URL(sent.url()).pathname); });
      const opened = performance.now();
      await tab.goto(`${origin}/`);
      await tab.locator('input[name="note"][data-ready="yes"]').waitFor({ timeout: 120_000 });
      await tab.locator('[data-marker="early"]').waitFor();
      const interactive = Math.round(performance.now() - opened);
      const early = await tab.locator('[data-marker="early"]').textContent();
      const beforeTyping = documents.length;
      await tab.evaluate(() => { window.__sameDocument = true; });
      await tab.locator('input[name="note"]').fill("kept across the navigation");
      await tab.getByRole("link", { name: "late" }).click();
      await tab.locator('[data-marker="late"][data-mounted="yes"]').waitFor({ timeout: 120_000 });
      // A reload Vite decided on arrives over its socket after the modules do.
      await tab.waitForTimeout(1500);
      await tab.locator('[data-marker="late"][data-mounted="yes"]').waitFor({ timeout: 120_000 });
      return {
        side, firstPage, interactive, early,
        path: new URL(tab.url()).pathname,
        late: await tab.locator('[data-marker="late"]').textContent(),
        server: await tab.locator('[data-marker="server"]').textContent(),
        sameDocument: await tab.evaluate(() => window.__sameDocument === true),
        note: await tab.locator('input[name="note"]').inputValue(),
        noteState: await tab.locator("output").getAttribute("data-note"),
        documents, documentsBeforeTyping: beforeTyping,
        reloadsLogged: log.split(RELOADING).length - 1,
      };
    } finally {
      await client.close();
    }
  });
}

function check(result) {
  console.log(JSON.stringify(result));
  if (reportOnly) return;
  const { side } = result;
  assert.equal(result.path, "/late", `${side}: the link went to /late`);
  assert.equal(result.early, "widget early in blue", `${side}: the home page's Client Component rendered its dependency`);
  assert.equal(result.late, "widget late", `${side}: the late Client Component rendered its dependency`);
  assert.equal(result.server, "server tool", `${side}: the page rendered its server-only dependency`);
  assert.equal(result.reloadsLogged, 0, `${side}: the dev server reloaded the page for a dependency it found late`);
  assert.deepEqual(result.documents, ["/"], `${side}: one document, the first`);
  assert.equal(result.sameDocument, true, `${side}: the window is the one the page loaded in`);
  assert.equal(result.note, "kept across the navigation", `${side}: the layout's input kept what was typed`);
  assert.equal(result.noteState, "kept across the navigation", `${side}: the layout's state kept what was typed`);
}

try {
  fixture();
  // Tarballs, so node_modules gets copies as from a registry (a linked folder is source to Vite, not a dependency).
  for (const name of ["widget-kit", "server-tool"]) run(resolve(dir, "vendor", name), "npm", ["pack", "--pack-destination", ".."]);
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(dir, "browsers");
  run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
  if (stage === "next" || stage === "both") for (let i = 0; i < runs; i++) check(await session("next"));
  if (stage === "start" || stage === "both") {
    migrateFixture(dir);
    for (let i = 0; i < runs; i++) check(await session("start"));
  }
  console.log(reportOnly ? "Cold dev: reported, nothing asserted" : "Cold dev: no reload under the user");
} finally {
  if (!inputs[1]) rmSync(dir, { recursive: true, force: true });
}

// The head of a 404: what Next.js keeps of a page's and its layouts' metadata when a page, a
// layout or generateMetadata ends in notFound(), and what the migrated app shows for the same
// URLs. One build per side, a real browser for both (Next.js streams a 404's title into the body).
//
//   node tests/tools/not-found-metadata.mjs [next|start|both] [dir]
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, request, run, withBuiltServer } from "./built-fixture.mjs";

const stage = process.argv[2] ?? "both";
assert.ok(["next", "start", "both"].includes(stage), "choose next, start, or both");
const dir = process.argv[3] ? resolve(process.argv[3]) : mkdtempSync(resolve(tmpdir(), "next-to-start-not-found-head-"));
const results = resolve(dir, "not-found-metadata.next.json");

const guard = 'import { notFound } from "next/navigation";';
const missing = (name) => `export default function Missing() { return <p data-fixture="missing:${name}">missing</p> }`;
const view = (name) => `<p data-fixture="page">${name}</p>`;

/** Every row is a URL that ends in a 404, except the `found` ones. */
const rows = [
  // Static metadata, notFound() in the page.
  "/page-static/missing",
  // generateMetadata that returns, notFound() in the page.
  "/page-generated/missing",
  // generateMetadata that itself calls notFound(); the page would render.
  "/meta-throws/missing",
  // A layout with no metadata calls notFound(); the pages below have static and generated metadata.
  "/guard/leaf",
  "/guard/deep/leaf",
  // The throwing layout has metadata of its own (a title template and a description).
  "/guard-meta/leaf",
  // A not-found.tsx with its own metadata, next to the page and in a parent segment.
  "/custom/missing",
  "/custom-parent/inner/missing",
  // A layout that loads, with a title template and a description, between the root and the page.
  "/section/missing",
  // A URL no page serves.
  "/nope",
];
// What Next.js 16 shows in the browser for each (measured; asserted below so a change in Next.js is seen).
const nextTitles = {
  "/page-static/missing": "Static page | Site",
  "/page-generated/missing": "Item missing | Site",
  "/meta-throws/missing": "Site",
  "/guard/leaf": "Guarded leaf | Site",
  "/guard/deep/leaf": "Guarded generated | Site",
  "/guard-meta/leaf": "Guard leaf · Guard",
  "/custom/missing": "Custom page | Site",
  "/custom-parent/inner/missing": "Inner page | Site",
  "/section/missing": "Section page · Section",
  "/nope": "Site",
};
// Known differences. A page's generateMetadata doesn't run behind a layout guard that failed.
const startTitles = { ...nextTitles, "/guard/deep/leaf": "Site" };
// The HTML of a 404, before any script runs, has the layouts' tags on both, for a browser and for a crawler: every
// title, description, keywords, og:title and robots tag in it is compared. Known difference: a nested
// not-found.tsx's non-title-only metadata export, which Next.js adds to that HTML, isn't read.
const notFoundFileMetadata = ["/custom/missing"];
// A crawler that can't run scripts gets a different head from Next.js: the layouts' and the
// not-found.tsx's metadata, not the page's. So does the migrated app, but for the not-found.tsx's.
const nextCrawlerTitles = {
  ...Object.fromEntries(rows.map((path) => [path, "Site"])),
  "/guard-meta/leaf": "Guard | Site",
  "/custom/missing": "Custom missing | Site",
  "/custom-parent/inner/missing": "Parent missing | Site",
  "/section/missing": "Section | Site",
};
// A page under a loading file that fails, or calls notFound(), after the loading UI went out: the status is
// already 200, and Next.js keeps the page's own title on both (it resolves metadata apart from the render).
const streamed = { "/streamed/fails": "Streamed page | Site", "/streamed/missing": "Streamed page | Site" };
// Known difference: a page with metadata waits for its head before the first byte, so its notFound() is still a 404.
const startStatus = { "/streamed/missing": 404 };
const found = ["/page-static/here", "/page-generated/here", "/meta-throws/here", "/custom/here", "/streamed/here", ...Object.keys(streamed)];

function fixture() {
  const files = {
    "package.json": JSON.stringify({
      private: true,
      dependencies: { next: "16.4.6", react: "19.2.0", "react-dom": "19.2.0" },
      devDependencies: { typescript: "5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0", playwright: "1.65.1" },
    }),
    "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "preserve", strict: false, allowJs: true, moduleResolution: "bundler", module: "esnext", target: "es2022", lib: ["dom", "es2022"], skipLibCheck: true, noEmit: true, esModuleInterop: true, resolveJsonModule: true, isolatedModules: true, incremental: true, plugins: [{ name: "next" }] }, include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"], exclude: ["node_modules"] }),
    "app/hydrated.tsx": '"use client";\nimport { useEffect } from "react";\nexport function Hydrated() { useEffect(() => { document.documentElement.dataset.hydrated = "yes"; }, []); return null }',
    "app/layout.tsx": `import { Hydrated } from "./hydrated";
export const metadata = { title: { default: "Site", template: "%s | Site" }, description: "site description", openGraph: { title: "Site card" }, keywords: ["site"] };
export default function Root({ children }) { return <html><body><main data-fixture="root">{children}</main><Hydrated /></body></html> }`,
    "app/not-found.tsx": missing("root"),
    "app/page.tsx": `import Link from "next/link";
export default function Home() { return <nav>${[...rows, ...found].map((path) => `<Link prefetch={false} href="${path}">${path}</Link>`).join(" ")}</nav> }`,
    "app/page-static/[id]/page.tsx": `${guard}
export const metadata = { title: "Static page", description: "static page description", openGraph: { title: "Static card" } };
export default async function Page({ params }) { if ((await params).id === "missing") notFound(); return ${view("static")} }`,
    "app/page-generated/[id]/page.tsx": `${guard}
export async function generateMetadata({ params }) { const { id } = await params; return { title: "Item " + id, description: "generated description " + id }; }
export default async function Page({ params }) { if ((await params).id === "missing") notFound(); return ${view("generated")} }`,
    "app/meta-throws/[id]/page.tsx": `${guard}
export async function generateMetadata({ params }) { const { id } = await params; if (id === "missing") notFound(); return { title: "Record " + id }; }
export default function Page() { return ${view("meta-throws")} }`,
    "app/guard/layout.tsx": `${guard}
export default async function Layout({ children }) { const off = await Promise.resolve(true); if (off) notFound(); return <section>{children}</section> }`,
    "app/guard/leaf/page.tsx": `export const metadata = { title: "Guarded leaf", description: "guarded leaf description" };
export default function Page() { return ${view("guarded")} }`,
    "app/guard/deep/leaf/page.tsx": `export async function generateMetadata() { return { title: "Guarded generated" }; }
export default function Page() { return ${view("guarded generated")} }`,
    "app/guard-meta/layout.tsx": `${guard}
export const metadata = { title: { default: "Guard", template: "%s · Guard" }, description: "guard description" };
export default async function Layout({ children }) { const off = await Promise.resolve(true); if (off) notFound(); return <section>{children}</section> }`,
    "app/guard-meta/leaf/page.tsx": `export const metadata = { title: "Guard leaf" };
export default function Page() { return ${view("guard leaf")} }`,
    "app/custom/[id]/not-found.tsx": `export const metadata = { title: "Custom missing", description: "custom missing description" };\n${missing("custom")}`,
    "app/custom/[id]/page.tsx": `${guard}
export const metadata = { title: "Custom page", description: "custom page description" };
export default async function Page({ params }) { if ((await params).id === "missing") notFound(); return ${view("custom")} }`,
    "app/custom-parent/not-found.tsx": `export const metadata = { title: "Parent missing" };\n${missing("custom-parent")}`,
    "app/custom-parent/layout.tsx": "export default function Layout({ children }) { return <section data-fixture=\"custom-parent\">{children}</section> }",
    "app/section/layout.tsx": `export const metadata = { title: { default: "Section", template: "%s · Section" }, description: "section description" };
export default function Layout({ children }) { return <section data-fixture="section">{children}</section> }`,
    "app/section/[id]/page.tsx": `${guard}
export const metadata = { title: "Section page", keywords: ["section page"] };
export default async function Page({ params }) { if ((await params).id === "missing") notFound(); return ${view("section")} }`,
    "app/streamed/loading.tsx": 'export default function Loading() { return <p data-fixture="loading">loading</p> }',
    "app/streamed/error.tsx": '"use client";\nexport default function Failed() { return <p data-fixture="missing:error">failed</p> }',
    "app/streamed/[id]/page.tsx": `${guard}
export const metadata = { title: "Streamed page", description: "streamed page description" };
export default async function Page({ params }) {
  const { id } = await params;
  await new Promise((done) => setTimeout(done, 100));
  if (id === "missing") notFound();
  if (id === "fails") throw new Error("the page failed");
  return ${view("streamed")}
}`,
    "app/custom-parent/inner/[id]/page.tsx": `${guard}
export const metadata = { title: "Inner page" };
export default async function Page({ params }) { if ((await params).id === "missing") notFound(); return ${view("inner")} }`,
  };
  for (const [path, text] of Object.entries(files)) {
    if (path === "package.json" && existsSync(resolve(dir, path))) continue;
    mkdirSync(dirname(resolve(dir, path)), { recursive: true });
    writeFileSync(resolve(dir, path), text);
  }
}

const headOf = () => ({
  title: document.title,
  titles: document.querySelectorAll("title").length,
  description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
  card: document.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? null,
  keywords: document.querySelector('meta[name="keywords"]')?.getAttribute("content") ?? null,
  robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? null,
  view: document.querySelector("[data-fixture^='missing:'], [data-fixture='page']")?.getAttribute("data-fixture") ?? null,
});

/** Each title and metadata tag of an HTML document as text, in document order (React hoists the ones in the body). */
function rawHead(html) {
  const tags = [];
  for (const match of html.matchAll(/<title>([^<]*)<\/title>|<meta\s+(?:name|property)="(description|og:title|keywords|robots)"\s+content="([^"]*)"/g))
    tags.push(match[1] !== undefined ? `title=${match[1]}` : `${match[2]}=${match[3]}`);
  return tags;
}

async function probe(side) {
  const { chromium } = await import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
  return withBuiltServer(dir, { framework: side, exactNextNetwork: side === "next" }, async (origin) => {
    const out = {};
    // A crawler that can't run scripts gets the head in the HTML's <head> on both.
    for (const path of [...rows, ...found]) {
      const { status, body } = await request(origin, path, { headers: { "user-agent": "Twitterbot/1.0" } });
      const head = body.split("</head>", 1)[0];
      out[path] = { status, crawlerTitle: head.match(/<title>([^<]*)<\/title>/)?.[1] ?? null };
    }
    // The raw HTML a browser gets, before any script runs: every title and metadata tag in it, in order.
    for (const path of [...rows, ...found]) {
      const { body } = await request(origin, path, { headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" } });
      out[path].html = rawHead(body);
    }
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ serviceWorkers: "block" });
      const page = await context.newPage();
      page.setDefaultTimeout(90_000);
      const hydrated = () => page.waitForFunction(() => document.documentElement.dataset.hydrated === "yes");
      const settled = async () => {
        await page.locator("[data-fixture^='missing:'], [data-fixture='page']").first().waitFor();
        // The title can arrive after the view: wait until two reads a moment apart agree.
        let last;
        for (let i = 0; i < 40; i++) {
          const now = JSON.stringify(await page.evaluate(headOf));
          if (now === last) return JSON.parse(now);
          last = now;
          await page.waitForTimeout(150);
        }
        return JSON.parse(last);
      };
      for (const path of [...rows, ...found]) {
        await page.goto(origin + path);
        await hydrated();
        out[path].document = await settled();
        await page.goto(origin + "/");
        await hydrated();
        await page.evaluate(() => { window.__sameDocument = true; });
        await page.getByRole("link", { name: path, exact: true }).click();
        await page.waitForURL(origin + path);
        out[path].navigation = { ...await settled(), sameDocument: await page.evaluate(() => window.__sameDocument === true) };
      }
    } finally {
      await browser.close();
    }
    return out;
  });
}

try {
  fixture();
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(dir, "browsers");
  let next = existsSync(results) ? JSON.parse(readFileSync(results, "utf8")) : undefined;
  if (stage === "next" || stage === "both") {
    buildNext(dir);
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
    next = await probe("next");
    writeFileSync(results, JSON.stringify(next, null, 2));
    console.log("Next.js", JSON.stringify(next));
    for (const path of rows) {
      assert.equal(next[path].status, 404, `Next.js ${path}`);
      assert.equal(next[path].document.title, nextTitles[path], `Next.js ${path}: document title`);
      assert.equal(next[path].navigation.title, nextTitles[path], `Next.js ${path}: title after client navigation`);
      assert.equal(next[path].document.robots, "noindex", `Next.js ${path}`);
      assert.equal(next[path].crawlerTitle, nextCrawlerTitles[path], `Next.js ${path}: crawler title`);
    }
    for (const [path, title] of Object.entries(streamed)) {
      assert.equal(next[path].status, 200, `Next.js ${path}`);
      assert.equal(next[path].document.title, title, `Next.js ${path}: document title`);
      assert.equal(next[path].navigation.title, title, `Next.js ${path}: title after client navigation`);
    }
  }
  if (stage === "start" || stage === "both") {
    assert.ok(next, "run the next stage in this directory first");
    buildMigrated(dir);
    const start = await probe("start");
    writeFileSync(resolve(dir, "not-found-metadata.start.json"), JSON.stringify(start, null, 2));
    console.log("Migrated", JSON.stringify(start));
    for (const path of [...rows, ...found]) {
      const expected = path in startTitles && startTitles[path] !== nextTitles[path]
        // Where the page's metadata didn't run, the head is the layouts': the URL no page serves has that on both.
        ? { ...next["/nope"].document, view: next[path].document.view } : next[path].document;
      assert.equal(start[path].status, startStatus[path] ?? next[path].status, `${path}: status`);
      assert.deepEqual(start[path].document, expected, `${path}: the document's head`);
      const { sameDocument, ...navigated } = start[path].navigation;
      const { sameDocument: _, ...nextNavigated } = next[path].navigation;
      // Only /nope has no page: Next loads a new document for that link.
      if (path === "/nope") assert.equal(next[path].navigation.sameDocument, false, `${path}: Next document navigation`);
      assert.equal(sameDocument, path !== "/nope", `${path}: same document`);
      assert.deepEqual(navigated, expected === next[path].document ? nextNavigated : expected, `${path}: the head after client navigation`);
      // /streamed/missing is a 404 document here and the end of a 200 stream on Next.js (startStatus).
      if (path in startStatus) continue;
      const html = (tags) => [...tags].sort();
      if (notFoundFileMetadata.includes(path)) {
        assert.deepEqual(html(start[path].html), html(next["/nope"].html), `${path}: the HTML has the layouts' tags`);
        assert.equal(start[path].crawlerTitle, next["/nope"].crawlerTitle, `${path}: a crawler's title`);
      } else {
        assert.deepEqual(html(start[path].html), html(next[path].html), `${path}: every title and metadata tag in the HTML`);
        assert.equal(start[path].crawlerTitle, next[path].crawlerTitle, `${path}: a crawler's title`);
      }
      if (path in startTitles) assert.equal(start[path].document.title, startTitles[path], `${path}: title`);
    }
  }
  console.log("Not-found metadata assertions passed");
} finally {
  if (!process.argv[3]) rmSync(dir, { recursive: true, force: true });
}

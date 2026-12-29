// NEXT_TO_START_HTTP=1 node --test tests/missing-document.test.ts
// Builds the same synthetic source with stock Next and with the real workflow.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-expect-error: a plain .mjs module without types
import { buildNext, request, run, withBuiltServer } from "./tools/built-fixture.mjs";

const DEFAULT_TITLE = "404: This page could not be found.";
const missing = (text: string) => `export default function Missing() { return <h1>${text}</h1>; }`;
const guard = `import { notFound } from "next/navigation";\nexport default function Page() { notFound(); }`;
const hydrated = `"use client";
import { useEffect } from "react";
export default function Hydrated() {
  useEffect(() => { document.documentElement.dataset.hydrated = "yes"; }, []);
  return null;
}`;
const headers = `export default { async headers() {
  return [{ source: "/:path*", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "same-origin" },
  ] }];
} };`;
const manifest = JSON.stringify({
  name: "missing-document", private: true, type: "module",
  scripts: { dev: "next dev", build: "next build", start: "next start" },
  dependencies: { next: "16.1.1", react: "19.2.3", "react-dom": "19.2.3" },
  devDependencies: { playwright: "1.65.1" },
});
const app = {
  "package.json": manifest,
  "next.config.mjs": headers,
  "app/hydrated.jsx": hydrated,
  "app/layout.jsx": `import Hydrated from "./hydrated";
export const metadata = { title: { default: "Reading room", template: "%s | Reading room" }, robots: "index, nofollow", referrer: "no-referrer", alternates: { canonical: "/" } };
export default function Root({ children }) { return <html lang="en"><body><header>Library shell</header>{children}<Hydrated /></body></html>; }`,
  "app/page.jsx": `import Link from "next/link";
export default function Home() { return <main><h1>Library home</h1>
  <Link prefetch={false} href="/fr/catalog/expired">Expired</Link>
  <Link prefetch={false} href="/fr/catalog/unmapped">Unmapped</Link>
  <Link prefetch={false} href="/withdrawn/42">Withdrawn</Link>
</main>; }`,
  "app/[locale]/layout.jsx": `export default async function Layout({ children, params }) {
  return <section aria-label={"Locale " + (await params).locale}>{children}</section>;
}`,
  "app/[locale]/catalog/layout.jsx": `export const metadata = { title: { default: "Catalog", template: "%s · Catalog" }, robots: "index, noarchive", referrer: "same-origin" };
export default function Layout({ children }) { return <section aria-label="Catalog shelf">{children}</section>; }`,
  "app/[locale]/catalog/not-found.jsx": `import Link from "next/link";
export const metadata = { title: "Item unavailable" };
export default function Missing() { return <><h1>Nothing in this slot</h1>
  <Link prefetch={false} href="/fr/catalog/available">Available</Link></>; }`,
  "app/[locale]/catalog/expired/page.jsx": `${guard}\nexport const metadata = { title: "Expired", robots: "index, nosnippet" };`,
  "app/[locale]/catalog/unknown/page.jsx": guard,
  "app/[locale]/catalog/available/page.jsx": `export const metadata = { robots: "index, noimageindex" };
export default function Page() { return <h1>Available item</h1>; }`,
  "app/withdrawn/[id]/page.jsx": `${guard}\nexport const metadata = { title: "Withdrawn", robots: "index, nosnippet" };`,
};
const localizedDocument = {
  "package.json": manifest,
  "next.config.mjs": headers,
  "app/hydrated.jsx": hydrated,
  "app/[language]/layout.jsx": `import Hydrated from "../hydrated";
export async function generateMetadata({ params }) { return { title: "Library " + (await params).language }; }
export default function Document({ children }) { return <html lang="fr"><body><header>Local shell</header>{children}<Hydrated /></body></html>; }`,
  "app/[language]/page.jsx": `import Link from "next/link";
export default function Page() { return <main><h1>Local home</h1><Link prefetch={false} href="/fr/archived">Archived</Link><Link prefetch={false} href="/fr/not/a/page">Unmapped</Link></main>; }`,
  "app/[language]/archived/page.jsx": guard,
  "app/[language]/not-found.jsx": missing("This archive is empty"),
};
const workflow = fileURLToPath(new URL("..", import.meta.url));
const cli = process.env.CODEMOD_CLI ?? fileURLToPath(new URL("../../../node_modules/.bin/codemod", import.meta.url));
const build = (dir: string, files: Record<string, string>, side: "next" | "start") => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  if (side === "next") return buildNext(dir);
  run(dir, cli, ["workflow", "run", "-w", workflow, "-t", dir, "--param", "install=false", "--param", "finalize=false",
    "--allow-dirty", "--no-interactive", "--disable-analytics"]);
  run(dir, "npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--package-lock=false"]);
  run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
};

const robots = (values: string[]) => new Set(values.flatMap(value => value.split(/\s*,\s*/)));
const htmlWithoutScripts = (body: string) => body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");

test("built 404 documents keep the correct view, SSR and browser title, and restrictive metadata", {
  skip: !process.env.NEXT_TO_START_HTTP && "builds real servers: set NEXT_TO_START_HTTP=1",
  timeout: 900_000,
}, async () => {
  const root = mkdtempSync(join(tmpdir(), "next-to-start-missing-document-"));
  const priorBrowsers = process.env.PLAYWRIGHT_BROWSERS_PATH;
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(root, "browsers");
  try {
    for (const [name, files] of [["root", app], ["localized", localizedDocument]] as const) {
      for (const side of ["next", "start"] as const) {
        const dir = join(root, `${name}-${side}`);
        build(dir, files, side);
        run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
        const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
        await withBuiltServer(dir, { framework: side, ready: name === "root" ? "/" : "/fr" }, async (origin: string) => {
          const browser = await chromium.launch();
          try {
            const page = await browser.newPage();
            const errors: string[] = [];
            page.on("pageerror", (error: Error) => errors.push(error.message));
            const rows = name === "root" ? [
              { path: "/fr/catalog/expired", ssrTitle: "Item unavailable · Catalog", title: "Expired · Catalog", view: "Nothing in this slot", ssrRobots: "noarchive", domRobots: "nosnippet", referrer: "same-origin", link: "Expired" },
              { path: "/fr/catalog/unknown", ssrTitle: "Item unavailable · Catalog", title: "Catalog | Reading room", view: "Nothing in this slot", ssrRobots: "noarchive", domRobots: "noarchive", referrer: "same-origin" },
              { path: "/fr/catalog/unmapped", ssrTitle: "Reading room", title: "Reading room", view: "This page could not be found.", ssrRobots: "nofollow", domRobots: "nofollow", referrer: "no-referrer", link: "Unmapped", unmatched: true },
              { path: "/withdrawn/42", ssrTitle: "Reading room", title: DEFAULT_TITLE, view: "This page could not be found.", ssrRobots: "nofollow", domRobots: "nosnippet", referrer: "no-referrer", link: "Withdrawn" },
            ] : [
              { path: "/fr/archived", ssrTitle: "Library fr", title: "Library fr", view: "This archive is empty", link: "Archived" },
              { path: "/fr/not/a/page", ssrTitle: DEFAULT_TITLE, title: DEFAULT_TITLE, view: "This page could not be found.", link: "Unmapped", unmatched: true },
              { path: "/", ssrTitle: DEFAULT_TITLE, title: DEFAULT_TITLE, view: "This page could not be found.", unmatched: true },
            ];
            const home = name === "root" ? "/" : "/fr";
            const waitForHydration = () => page.waitForFunction(() => document.documentElement.dataset.hydrated === "yes");
            for (const row of rows) {
              const { path, title, view, unmatched } = row;
              const label = `${side} ${path}`;
              const { status, headers: response, body } = await request(origin, path, { headers: { "user-agent": "Twitterbot/1.0" } });
              assert.equal(status, 404, label);
              assert.equal(response["x-content-type-options"], "nosniff", label);
              assert.equal(response["referrer-policy"], "same-origin", label);
              const html = htmlWithoutScripts(body);
              const titles = [...html.matchAll(/<title>([^<]*)<\/title>/g)].map(match => match[1]);
              assert.ok(titles.includes(row.ssrTitle), `${label}: SSR title, saw ${titles.join(", ")}`);
              const rawRobots = robots([...html.matchAll(/<meta name="robots" content="([^"]+)"/g)].map(match => match[1]!));
              assert.ok(rawRobots.has("noindex"), `${label}: SSR noindex`);
              if (row.ssrRobots) assert.ok(rawRobots.has(row.ssrRobots), `${label}: SSR restrictive directive ${row.ssrRobots}`);
              // Stock can encode the entire user view in Flight here. Start must render visible SSR markup.
              if (side === "start" || unmatched) assert.ok(html.includes(view), `${label}: SSR view`);
              if (unmatched) assert.doesNotMatch(html, /Catalog shelf|Local shell|Nothing in this slot|This archive is empty/);

              const documentResponse = await page.goto(origin + path);
              assert.equal(documentResponse?.status(), 404, label);
              if (name === "root" || !unmatched) await waitForHydration();
              const assertDocument = async () => {
                await page.getByRole("heading", { name: view, exact: true }).waitFor();
                try {
                  await page.waitForFunction((wanted: string) => document.title === wanted, title);
                } catch (error) {
                  assert.equal(await page.title(), title, `${label}: title in browser`);
                  throw error;
                }
                const contents = await page.locator('meta[name="robots"]').evaluateAll((tags: Element[]) =>
                  tags.map(tag => tag.getAttribute("content") ?? ""));
                assert.ok(robots(contents).has("noindex"), `${label}: DOM noindex`);
                if (row.domRobots) assert.ok(robots(contents).has(row.domRobots), `${label}: DOM restrictive directive ${row.domRobots}`);
                if (row.referrer) assert.equal(await page.locator('meta[name="referrer"]').getAttribute("content"), row.referrer, label);
                if (name === "root") assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "/", label);
                if (unmatched) {
                  assert.equal(await page.getByRole("region", { name: "Catalog shelf" }).count(), 0, label);
                  assert.doesNotMatch(await page.locator("body").innerText(), /Local shell/);
                } else if (path.startsWith("/fr/catalog/")) {
                  assert.equal(await page.getByRole("region", { name: "Locale fr" }).count(), 1, label);
                  assert.equal(await page.getByRole("region", { name: "Catalog shelf" }).count(), 1, label);
                }
              };
              await assertDocument();
              if (row.link) {
                await page.goto(origin + home);
                await waitForHydration();
                await page.evaluate(() => { Reflect.set(window, "__sameDocument", true); });
                await page.getByRole("link", { name: row.link, exact: true }).click();
                await page.waitForURL(origin + path);
                await assertDocument();
                // Both servers recheck unmatched URLs with a document request.
                // A real page that calls notFound() stays in the current document.
                assert.equal(await page.evaluate(() => Reflect.get(window, "__sameDocument") === true), !unmatched, label);
                if (row.link === "Expired") {
                  await page.getByRole("link", { name: "Available", exact: true }).click();
                  await page.waitForURL(origin + "/fr/catalog/available");
                  await page.getByRole("heading", { name: "Available item" }).waitFor();
                  assert.deepEqual(await page.locator('meta[name="robots"]').evaluateAll((tags: Element[]) =>
                    tags.map(tag => tag.getAttribute("content"))), ["index, noimageindex"], `${label}: live page policy`);
                  if (side === "start") assert.equal(await page.evaluate(() => Reflect.get(window, "__sameDocument")), true, label);
                  await page.goBack();
                  await page.waitForURL(origin + path);
                  await assertDocument();
                }
              }
            }
            const found = await page.goto(origin + (name === "root" ? "/fr/catalog/available" : home));
            assert.equal(found?.status(), 200);
            await waitForHydration();
            await page.getByRole("heading", { name: name === "root" ? "Available item" : "Local home", exact: true }).waitFor();
            assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 0, "noindex must not leak to a found page");
            if (name === "root") assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "index, noimageindex");
            assert.deepEqual(errors, [], `${side} ${name}: no browser errors`);
          } finally { await browser.close(); }
        });
      }
    }
  } finally {
    if (priorBrowsers === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    rmSync(root, { recursive: true, force: true });
  }
});

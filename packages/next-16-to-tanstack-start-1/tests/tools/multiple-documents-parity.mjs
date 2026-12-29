// Production, loopback only. Pass a disposable fixture path and the shared browser tools directory.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, withBuiltServer } from "./built-fixture.mjs";

const [fixturePath, browserPath] = process.argv.slice(2);
assert.ok(fixturePath && browserPath, "usage: node multiple-documents-parity.mjs <fresh fixture> <browser tools>");
const fixture = resolve(fixturePath);
assert.ok(!existsSync(resolve(fixture, "src/start/migration.json")), "requires a fresh fixture");
function write(file, text) {
  const path = resolve(fixture, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
const { chromium } = await import(pathToFileURL(resolve(browserPath, "node_modules/playwright/index.mjs")));
const layout = (lang, label) => `import Counter from "../counter";
export const metadata = { title: "${label} layout" };
export default function Layout({ children }) {
  return <html lang="${lang}"><body className="doc-${lang}"><main><Counter />{children}</main></body></html>;
}
`;
write("package.json", JSON.stringify({
  name: "multiple-documents-parity", private: true, type: "module",
  scripts: { build: "next build", start: "next start" },
  dependencies: { next: "16.2.11", react: "19.2.7", "react-dom": "19.2.7" },
  devDependencies: { typescript: "5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0" },
}));
write(".gitignore", "node_modules/\n.next/\n.output/\n");
write("app/counter.jsx", `"use client";
import { useEffect, useState } from "react";
export default function Counter() {
  const [value, setValue] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <button id="counter" data-ready={ready} onClick={() => setValue(previous => previous + 1)}>{value}</button>;
}
`);
write("app/(home)/layout.jsx", layout("en", "Home"));
write("app/(home)/page.jsx", `import Link from "next/link";
export default function Home() { return <><h1>Home</h1><Link id="about" href="/about" prefetch={false}>About</Link></>; }
`);
write("app/(home)/about/page.jsx", `import Link from "next/link";
export default function About() { return <><h1>About</h1><Link id="shop" href="/store/featured?campaign=spring#detail" prefetch={false}>Shop</Link></>; }
`);
write("app/(shop)/store/[item]/layout.jsx", layout("fr", "Shop").replace("../counter", "../../../counter"));
write("app/(shop)/store/[item]/page.jsx", `import Link from "next/link";
export default function Shop() { return <><h1 id="detail">Shop</h1><Link id="home" href="/" prefetch={false}>Home</Link></>; }
`);

async function check(framework) {
  return withBuiltServer(fixture, { framework }, async (origin) => {
    const receipts = [];
    for (const [url, lang, title] of [["/", "en", "Home layout"], ["/about", "en", "Home layout"], ["/store/featured", "fr", "Shop layout"]]) {
      const response = await fetch(origin + url, { redirect: "manual" });
      const body = await response.text();
      assert.equal(response.status, 200, `${framework} ${url}`);
      assert.equal([...body.matchAll(/<html\b/g)].length, 1, `${framework} ${url} html count`);
      assert.equal([...body.matchAll(/<body\b/g)].length, 1, `${framework} ${url} body count`);
      assert.match(body, new RegExp(`<html[^>]*lang="${lang}"`));
      assert.match(body, new RegExp(`<body[^>]*class="doc-${lang}"`));
      assert.match(body, new RegExp(`<title>${title}</title>`));
      receipts.push({ url, status: response.status, lang, title, cacheControl: response.headers.get("cache-control") });
    }
    const missing = await fetch(origin + "/no-such", { redirect: "manual" });
    const missingBody = await missing.text();
    assert.equal(missing.status, 404);
    assert.match(missingBody, /<title>404: This page could not be found\.<\/title>/);
    assert.equal(missingBody.match(/<html[^>]*>/)?.[0], "<html>");
    assert.doesNotMatch(missingBody, /class="doc-(?:en|fr)"/);
    receipts.push({ url: "/no-such", status: missing.status, html: missingBody.match(/<html[^>]*>/)?.[0] });
    const browser = await chromium.launch({ executablePath: resolve(browserPath, "chromium"), headless: true, args: ["--no-sandbox"] });
    const errors = [];
    const documents = [];
    try {
      const page = await browser.newPage();
      await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      page.on("request", request => {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(new URL(request.url()).pathname);
      });
      await page.goto(origin + "/", { waitUntil: "load" });
      await page.waitForFunction(() => document.querySelector("#counter")?.textContent === "0");
      await page.waitForSelector('#counter[data-ready="true"]');
      await page.locator("#counter").click();
      await page.waitForFunction(() => document.querySelector("#counter")?.textContent === "1");
      await page.locator("#about").click();
      await page.waitForURL("**/about");
      await page.getByRole("heading", { name: "About" }).waitFor();
      assert.equal(await page.locator("#counter").textContent(), "1", `${framework} same document retains layout state`);
      assert.equal(documents.filter(path => path === "/about").length, 0, `${framework} no document request for same root`);
      await page.locator("#shop").click();
      await page.waitForURL("**/store/featured?campaign=spring#detail");
      await page.getByRole("heading", { name: "Shop" }).waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), "fr");
      assert.equal(await page.locator("#counter").textContent(), "0", `${framework} cross document resets state`);
      assert.deepEqual(documents.slice(0, 2), ["/", "/store/featured"], `${framework} cross-document link is a document request`);
      await page.goBack();
      await page.waitForURL("**/about");
      assert.equal(await page.locator("html").getAttribute("lang"), "en");
      await page.goForward();
      await page.waitForURL("**/store/featured?campaign=spring#detail");
      assert.equal(await page.locator("html").getAttribute("lang"), "fr");
      assert.deepEqual(errors, [], `${framework} browser errors`);
      console.log(JSON.stringify({ framework, receipts, documents, errors }));
    } finally { await browser.close(); }
  });
}
buildNext(fixture);
await check("next");
buildMigrated(fixture);
await check("start");

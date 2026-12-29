// node probe.mjs <origin> <path to playwright-core index.mjs>
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [origin, playwright] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(resolve(playwright)).href);
const pages = ["/", "/plain", "/blog/a", "/files/x/y", "/docs/guide", "/own", "/color", "/twice/deep", "/clear"];

const wanted = /<title>[^<]*<\/title>|<meta name="(?:description|robots|referrer|theme-color|twitter:[^"]*)"[^>]*>|<meta property="og:[^"]*"[^>]*>|<link [^>]*rel="(?:canonical|alternate)"[^>]*>/g;
const attributes = (tag) => tag.startsWith("<title") ? tag : [...tag.matchAll(/ ([\w-]+)="([^"]*)"/g)].map(([, name, value]) => `${name.toLowerCase()}=${value}`).sort().join(" ");

const result = { html: {}, browser: {} };
for (const path of pages) {
  const response = await fetch(origin + path);
  result.html[path] = { status: response.status, head: ((await response.text()).match(wanted) ?? []).map(attributes).sort() };
}
const browser = await chromium.launch();
try {
  for (const path of [...pages, "/gone"]) {
    const page = await browser.newPage();
    await page.goto(origin + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    result.browser[path] = await page.evaluate(() => ({
      title: document.title,
      tags: [...document.querySelectorAll('meta[name="description"], meta[name="robots"], meta[name^="twitter:"], meta[property^="og:"], link[rel="canonical"]')]
        .map((tag) => `${tag.getAttribute("name") ?? tag.getAttribute("property") ?? tag.getAttribute("rel")}=${tag.getAttribute("content") ?? tag.getAttribute("href")}`).sort(),
    }));
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(result, null, 2));

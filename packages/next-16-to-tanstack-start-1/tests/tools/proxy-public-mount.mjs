// Opt in: node tests/tools/proxy-public-mount.mjs
// Installs and builds a Next app, then exercises the migrated production and dev servers.
// Install Playwright's Chromium first, or point CHROMIUM_PATH at a local executable.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, migrateFixture, request, run, withBuiltServer } from "./built-fixture.mjs";

const root = mkdtempSync(join(tmpdir(), "proxy-mount-"));
const prefix = "/mount"; // only passed to server processes, never to the build
const files = {
  "package.json": JSON.stringify({
    name: "proxy-mount-fixture",
    private: true,
    type: "module",
    dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { playwright: "1.58.2" },
  }),
  "next.config.mjs": "export default {};",
  "proxy.js": `import { NextResponse } from 'next/server';
export function proxy(request) {
  const prefix = process.env.MOUNT_PREFIX;
  const { pathname } = request.nextUrl;
  if (pathname === '/members' && !request.cookies.has('fixture-viewer'))
    return NextResponse.redirect(new URL('/mount/login', request.url));
  if (pathname === '/mount/sale') return NextResponse.next();
  if (prefix && (pathname === prefix || pathname.startsWith(prefix + '/'))) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(prefix.length) || '/';
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}
export const config = { matcher: ['/:path*'] };`,
  "app/layout.jsx": `export const metadata = { title: 'Mount fixture' }; export default function Layout({children}) { return <html><body>{children}</body></html> }`,
  "app/nav.jsx": `'use client';
import Link from 'next/link'; import {useEffect,useState} from 'react';
export default function Nav({prefix}) { const [ready,setReady]=useState(false); useEffect(()=>setReady(true),[]); return <><p id="hydration">{ready?'HYDRATED':'SERVER'}</p><nav><Link prefetch={false} id="catalog" href={prefix+'/catalog?view=grid'}>Catalog</Link> <Link prefetch={false} id="dynamic" href={prefix+'/catalog/blue?view=detail'}>Blue</Link> <Link id="exit" href="/catalog">Exit</Link> <Link id="sale" href="/mount/sale">Sale</Link> <Link prefetch={false} id="members" href="/mount/members">Members</Link></nav></> }`,
  "app/mount/sale/page.jsx": `export default function Sale(){return <h1>Public sale</h1>}`,
  "app/members/page.jsx": `import {connection} from 'next/server'; export default async function Members(){ await connection(); return <h1>Member view</h1> }`,
  "app/login/page.jsx": `export default function Login(){return <><h1>Fixture login</h1><form action="/api/login" method="post"><button>Sign in</button></form></>}`,
  "app/api/login/route.js": `import { NextResponse } from 'next/server';
export function POST() {
  const response = new NextResponse('Signed in', { headers: { 'content-type': 'text/plain' } });
  response.cookies.set('fixture-viewer', 'signed-in', { httpOnly: true, sameSite: 'lax', path: '/' });
  return response;
}`,
  "app/sale/page.jsx": `export default function Other(){return <h1>Different sale</h1>}`,
  "app/page.jsx": `import {connection} from 'next/server'; import Nav from './nav'; export default async function Home(){ await connection(); return <><h1>HOME</h1><Nav prefix={process.env.MOUNT_PREFIX || ''}/></> }`,
  "app/catalog/page.jsx": `import {connection} from 'next/server'; import Nav from '../nav'; export default async function Catalog(){ await connection(); return <><h1>CATALOG</h1><Nav prefix={process.env.MOUNT_PREFIX || ''}/></> }`,
  "app/catalog/[slug]/page.jsx": `import {connection} from 'next/server'; import Nav from '../../nav'; export default async function Item({params}){ await connection(); const {slug}=await params; return <><h1>ITEM {slug}</h1><Nav prefix={process.env.MOUNT_PREFIX || ''}/></> }`,
  "app/api/ping/route.js": `export function GET(){ return Response.json({pong:true}) }`,
  "app/old/page.jsx": `import {connection} from 'next/server'; import {redirect} from 'next/navigation'; export default async function Old(){ await connection(); redirect((process.env.MOUNT_PREFIX || '')+'/catalog') }`,
  "app/not-found.jsx": `export default function NotFound(){ return <h1>ACTUAL MISSING</h1> }`,
  "public/check.txt": "ASSET OK\n",
};
for (const [name, body] of Object.entries(files)) {
  const path = join(root, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}

async function probe(origin, label) {
  const result = { http: {}, browser: {}, errors: [] };
  for (const path of [
    "/catalog",
    "/mount/catalog",
    "/catalog/blue",
    "/mount/catalog/blue",
    "/check.txt",
    "/mount/check.txt",
    "/api/ping",
    "/mount/api/ping",
    "/old",
    "/mount/old",
    "/missing",
    "/mount/missing",
  ]) {
    const r = await request(origin, path);
    result.http[path] = { status: r.status, location: r.headers.location ?? null, body: r.body };
  }
  const { chromium } = await import(pathToFileURL(resolve(root, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    page.on("pageerror", (e) => result.errors.push("pageerror: " + e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /hydrat|did not match|minified react/i.test(m.text()))
        result.errors.push("console: " + m.text());
    });
    let docs = 0;
    page.on("request", (req) => {
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) docs++;
    });
    async function snap(key, response = null) {
      await page.waitForTimeout(700);
      result.browser[key] = {
        status: response?.status() ?? null,
        title: await page.title(),
        text: await page.locator("body").innerText(),
        hydration: await page
          .locator("#hydration")
          .textContent({ timeout: 500 })
          .catch(() => null),
        url: new URL(page.url()).pathname + new URL(page.url()).search,
        sameDocument: await page.evaluate(() => window.__mountWitness === true),
        docs,
      };
    }
    for (const path of [
      "/catalog",
      "/mount/catalog",
      "/catalog/blue",
      "/mount/catalog/blue",
      "/missing",
      "/mount/missing",
    ]) {
      const res = await page.goto(origin + path, { waitUntil: "networkidle" });
      await snap("hard " + path, res);
    }
    let res = await page.goto(origin + "/mount", { waitUntil: "networkidle" });
    await snap("home", res);
    await page.evaluate(() => {
      window.__mountWitness = true;
    });
    const before = docs;
    await page.locator("#catalog").click();
    await page.waitForURL("**/mount/catalog?view=grid");
    await snap("client catalog");
    result.browser["client catalog"].newDocuments = docs - before;
    const beforeDynamic = docs;
    await page.locator("#dynamic").click();
    await page.waitForURL("**/mount/catalog/blue?view=detail");
    await snap("client dynamic");
    result.browser["client dynamic"].newDocuments = docs - beforeDynamic;
    const beforeBack = docs;
    await page.goBack({ waitUntil: "networkidle" });
    await snap("back");
    result.browser.back.newDocuments = docs - beforeBack;
    const beforeForward = docs;
    await page.goForward({ waitUntil: "networkidle" });
    await snap("forward");
    result.browser.forward.newDocuments = docs - beforeForward;
    res = await page.reload({ waitUntil: "networkidle" });
    await snap("reload dynamic", res);
    res = await page.goto(origin + "/mount/catalog?view=grid", { waitUntil: "networkidle" });
    await snap("hard catalog query", res);
    res = await page.reload({ waitUntil: "networkidle" });
    await snap("reload catalog", res);
    await page.goto(origin + "/mount/catalog", { waitUntil: "networkidle" });
    assert.equal(await page.locator("#exit").getAttribute("href"), "/catalog");
    await page.locator("#exit").click();
    await page.waitForURL(origin + "/catalog");
    await page.waitForFunction(() => document.querySelector("#hydration")?.textContent === "HYDRATED");
    await snap("leave alias");
    await page.goto(origin + "/mount/catalog", { waitUntil: "networkidle" });
    await page.locator("#sale").click();
    await page.waitForURL(origin + "/mount/sale");
    await page.getByRole("heading", { name: "Public sale" }).waitFor();
    assert.equal(await page.locator("h1").innerText(), "Public sale");
    for (const signedIn of [false, true]) {
      const expected = signedIn ? "Member view" : "Fixture login";
      const path = signedIn ? "/mount/members" : "/mount/login";
      for (const via of ["document", "link"]) {
        if (via === "document") await page.goto(origin + "/mount/members", { waitUntil: "networkidle" });
        else {
          await page.goto(origin + "/mount/catalog", { waitUntil: "networkidle" });
          await page.evaluate(() => { window.__mountWitness = true; });
          await page.locator("#members").click();
        }
        await page.getByRole("heading", { name: expected }).waitFor({ timeout: 8000 });
        assert.equal(page.url(), origin + path, `${label} ${via} ${expected}`);
        if (signedIn && via === "link")
          assert.equal(await page.evaluate(() => window.__mountWitness === true), true, `${label} signed-in client navigation`);
        console.log(label, via, expected);
      }
      if (!signedIn) {
        await page.getByRole("button", { name: "Sign in" }).click();
        await page.getByText("Signed in", { exact: true }).waitFor();
      }
    }
  } catch (error) {
    result.errors.push("probe: " + error.message);
  } finally {
    await browser.close();
  }
  console.log(label + " browser observations: " + JSON.stringify(result.browser), result.errors);
  return result;
}
function verify(r, label) {
  const statuses = {
    "/catalog": 200,
    "/mount/catalog": 200,
    "/catalog/blue": 200,
    "/mount/catalog/blue": 200,
    "/check.txt": 200,
    "/mount/check.txt": 200,
    "/api/ping": 200,
    "/mount/api/ping": 200,
    "/old": 307,
    "/mount/old": 307,
    "/missing": 404,
    "/mount/missing": 404,
  };
  for (const [p, s] of Object.entries(statuses)) assert.equal(r.http[p].status, s, `${label} HTTP ${p}`);
  for (const p of ["/catalog", "/mount/catalog"])
    assert.match(r.http[p].body, /<h1>CATALOG<\/h1>/, `${label} ${p} body`);
  for (const p of ["/catalog/blue", "/mount/catalog/blue"])
    assert.match(r.http[p].body, /<h1>ITEM (?:<!-- -->)?blue<\/h1>/, `${label} ${p} body`);
  for (const p of ["/missing", "/mount/missing"])
    assert.match(r.http[p].body, /<h1>ACTUAL MISSING<\/h1>/, `${label} ${p} body`);
  for (const p of ["/check.txt", "/mount/check.txt"])
    assert.equal(r.http[p].body, "ASSET OK\n", `${label} ${p} body`);
  for (const p of ["/api/ping", "/mount/api/ping"])
    assert.deepEqual(JSON.parse(r.http[p].body), { pong: true }, `${label} ${p} body`);
  for (const p of ["/old", "/mount/old"])
    assert.equal(r.http[p].location, "/mount/catalog", `${label} ${p} location`);
  const rows = [
    ["hard /catalog", "CATALOG", 200, "/catalog"],
    ["hard /mount/catalog", "CATALOG", 200, "/mount/catalog"],
    ["hard /catalog/blue", "ITEM blue", 200, "/catalog/blue"],
    ["hard /mount/catalog/blue", "ITEM blue", 200, "/mount/catalog/blue"],
    ["home", "HOME", 200, "/mount"],
    ["client catalog", "CATALOG", null, "/mount/catalog?view=grid"],
    ["client dynamic", "ITEM blue", null, "/mount/catalog/blue?view=detail"],
    ["back", "CATALOG", null, "/mount/catalog?view=grid"],
    ["forward", "ITEM blue", null, "/mount/catalog/blue?view=detail"],
    ["reload dynamic", "ITEM blue", 200, "/mount/catalog/blue?view=detail"],
    ["hard catalog query", "CATALOG", 200, "/mount/catalog?view=grid"],
    ["reload catalog", "CATALOG", 200, "/mount/catalog?view=grid"],
    ["leave alias", "CATALOG", null, "/catalog"],
  ];
  for (const [key, text, status, url] of rows) {
    const b = r.browser[key];
    assert.equal(b.status, status, `${label} ${key} status`);
    assert.equal(b.title, "Mount fixture", `${label} ${key} title`);
    assert.equal(b.text, `${text}\n\nHYDRATED\n\nCatalog Blue Exit Sale Members`, `${label} ${key} visible body`);
    assert.equal(b.hydration, "HYDRATED", `${label} ${key} hydration`);
    assert.equal(b.url, url, `${label} ${key} URL`);
  }
  for (const key of ["client catalog", "client dynamic", "back", "forward"]) {
    assert.equal(r.browser[key].sameDocument, true, `${label} ${key} same document`);
    assert.equal(r.browser[key].newDocuments, 0, `${label} ${key} no document request`);
  }
  for (const p of ["/missing", "/mount/missing"]) {
    const b = r.browser["hard " + p];
    assert.equal(b.status, 404, `${label} ${p}`);
    assert.equal(b.title, "Mount fixture");
    assert.equal(b.text, "ACTUAL MISSING");
    assert.equal(b.hydration, null);
    assert.equal(b.url, p);
  }
  assert.deepEqual(r.errors, [], `${label} browser errors`);
}
const results = {};
const failures = [];
async function measure(framework, label) {
  try {
    results[label] = await withBuiltServer(root, { framework, ready: "/catalog", readyTimeout: 60000 }, (origin) =>
      probe(origin, label),
    );
  } catch (e) {
    failures.push(`${label} probe: ${e.stack}`);
  }
  if (results[label])
    try {
      verify(results[label], label);
    } catch (e) {
      failures.push(`${label} verify: ${e.stack}`);
    }
}

async function noPrefix(framework, label) {
  delete process.env.MOUNT_PREFIX;
  try {
    await withBuiltServer(root, { framework, ready: "/catalog", readyTimeout: 60000 }, async (origin) => {
      for (const [path, status, body] of [
        ["/catalog", 200, "CATALOG"],
        ["/mount/catalog", 404, "ACTUAL MISSING"],
        ["/api/ping", 200, "pong"],
        ["/check.txt", 200, "ASSET OK"],
      ]) {
        const r = await request(origin, path);
        assert.equal(r.status, status, `${label} no-prefix ${path} status`);
        assert.ok(r.body.includes(body), `${label} no-prefix ${path} body`);
      }
      const { chromium } = await import(pathToFileURL(resolve(root, "node_modules/playwright/index.mjs")).href);
      const browser = await chromium.launch({
        headless: true,
        ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
        args: ["--no-sandbox"],
      });
      try {
        const page = await browser.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error" && /hydrat|did not match|minified react/i.test(m.text())) errors.push(m.text());
        });
        const res = await page.goto(origin + "/catalog", { waitUntil: "networkidle" });
        await page.waitForFunction(() => document.querySelector("#hydration")?.textContent === "HYDRATED");
        assert.equal(res.status(), 200);
        assert.equal(await page.title(), "Mount fixture");
        assert.equal(await page.locator("h1").textContent(), "CATALOG");
        assert.equal(await page.locator("#catalog").getAttribute("href"), "/catalog?view=grid");
        assert.deepEqual(errors, [], `${label} no-prefix browser errors`);
      } finally {
        await browser.close();
      }
    });
  } catch (e) {
    failures.push(`${label} no-prefix: ${e.stack}`);
  }
}

try {
  delete process.env.MOUNT_PREFIX;
  buildNext(root);
  process.env.MOUNT_PREFIX = prefix;
  await measure("next", "Next production");
  if (results["Next production"]) {
    const wrong = structuredClone(results["Next production"]);
    wrong.browser["hard /mount/catalog"].text = "ACTUAL MISSING";
    assert.throws(() => verify(wrong, "wrong-body control"), /visible body/, "wrong visible body must fail");
    console.log("wrong-body failure control passed");
  }
  await noPrefix("next", "Next production");
  delete process.env.MOUNT_PREFIX;
  migrateFixture(root);
  run(root, "npm", ["install", "--no-audit", "--no-fund"]);
  run(root, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
  process.env.MOUNT_PREFIX = prefix;
  await measure("start", "Start production");
  await measure("dev", "Vite dev");
  await noPrefix("start", "Start production");
  await noPrefix("dev", "Vite dev");
  if (failures.length) throw new Error(failures.join("\n\n"));
  console.log("All proxy mount controls passed");
} finally {
  delete process.env.MOUNT_PREFIX;
  rmSync(root, { recursive: true, force: true });
}

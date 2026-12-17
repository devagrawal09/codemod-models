import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildMigrated, buildNext, run, withBuiltServer } from "./built-fixture.mjs";

export const spellings = ["%2F", "%2f", "%5C", "%252F", "%2E%2E", "..%2F..", "%00", "%20", "+", "%C3%A9", "é", ":", ";"];
const shapes = { one: "[slug]", many: "[...parts]", optional: "[[...parts]]" };
const browserTo = "/one/..%2F..";

export function writeParamFixture(dir) {
  const files = {
    "package.json": JSON.stringify({
      name: "param-encoding-fixture", private: true, type: "module",
      scripts: { build: "next build" },
      dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
      devDependencies: { playwright: "1.65.1", typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" },
    }),
    "app/layout.tsx": 'export default function Root({ children }) { return <html><body>{children}</body></html> }',
    "app/page.tsx": 'import Link from "next/link"; import Client from "./client"; export default function Home() { return <><Client/><Link prefetch={false} href="' + browserTo + '">Navigate</Link></> }',
    "app/client.tsx": '"use client"; import { useEffect } from "react"; import { useParams, usePathname } from "next/navigation"; export default function Client() { const path = usePathname(), params = useParams(); useEffect(() => { document.documentElement.dataset.hydrated = "yes" }, []); return <div id="hooks" data-value={JSON.stringify({ path, params })}/> }',
    "proxy.ts": 'import { NextResponse, type NextRequest } from "next/server"; export function proxy(request: NextRequest) { const res = NextResponse.next(); res.headers.set("x-observed-proxy", encodeURIComponent(request.nextUrl.pathname)); return res; }',
    "next.config.mjs": 'const sources = ["/one/:param", "/many/:param*", "/optional/:param*"]; export default { async headers() { return sources.map(source => ({ source: "/header" + source, headers: [{ key: "x-observed-rule", value: "x:param*" }] })); }, async redirects() { return sources.map(source => ({ source: "/redirect" + source, destination: "/target/:param*", permanent: false })); } };',
  };
  for (const [kind, segment] of Object.entries(shapes)) {
    const base = "app/" + kind + "/" + segment;
    files[base + "/layout.tsx"] = 'export default async function Layout({ children, params }) { return <div id="layout" data-value={JSON.stringify(await params)}>{children}</div> }';
    files[base + "/page.tsx"] = 'import Client from "../../client"; export async function generateMetadata({ params }) { return { title: encodeURIComponent(JSON.stringify(await params)) }; } export default async function Page({ params }) { return <><div id="page" data-value={JSON.stringify(await params)}/><Client/></> }';
    files["app/handler-" + kind + "/" + segment + "/route.ts"] = 'export async function GET(request, { params }) { return Response.json(await params); }';
  }
  for (const [path, content] of Object.entries(files)) {
    const target = resolve(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

const htmlEntities = { quot: '"', amp: "&", lt: "<", gt: ">", "#x27": "'", "#39": "'" };
function htmlValue(body, id) {
  const value = body.match(new RegExp('id="' + id + '" data-value="([^"]*)"'))?.[1];
  return value === undefined ? null : JSON.parse(value.replace(/&([^;]+);/g, (_, key) => htmlEntities[key] ?? "&" + key + ";"));
}
function get(origin, path) {
  // The options overload preserves percent-encoded dot segments and sends the raw Latin-1 row.
  return new Promise((resolve, reject) => {
    const url = new URL(origin);
    const req = request({ hostname: url.hostname, port: url.port, path }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", text => { body += text; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
      res.on("error", reject);
    });
    req.setTimeout(10000, () => req.destroy(new Error(path + " timed out")));
    req.on("error", reject);
    req.end();
  });
}

export async function paramTable(origin, followCanonical = false) {
  const rows = {};
  for (const kind of Object.keys(shapes)) {
    for (const spelling of kind === "optional" ? [...spellings, null] : spellings) {
      const suffix = spelling === null ? "" : "/" + spelling + (kind === "one" ? "" : "/tail");
      const row = {};
      for (const role of ["page", "handler", "header", "redirect"]) {
        const prefix = role === "page" ? "/" : role === "handler" ? "/handler-" : "/" + role + "/";
        const path = prefix + kind + suffix;
        let res = await get(origin, path);
        if (followCanonical && res.status === 308 && res.headers.location) {
          const location = new URL(res.headers.location, origin);
          assert.equal(location.origin, origin, path);
          res = await get(origin, location.pathname + location.search);
        }
        const title = res.body.match(/<title>([^<]+)<\/title>/)?.[1];
        row[role] = {
          status: res.status,
          proxy: res.headers["x-observed-proxy"] ? decodeURIComponent(res.headers["x-observed-proxy"]) : null,
          rule: res.headers["x-observed-rule"] ?? null,
          ...(role === "redirect" ? { location: res.headers.location ?? null } : role === "handler"
            ? { params: res.headers["content-type"]?.startsWith("application/json") ? JSON.parse(res.body) : null }
            : role === "page" ? { page: htmlValue(res.body, "page"), layout: htmlValue(res.body, "layout"), hooks: htmlValue(res.body, "hooks"),
                metadata: title?.startsWith("%7B") ? JSON.parse(decodeURIComponent(title)) : null } : {}),
        };
      }
      rows[kind + "/" + (spelling ?? "(none)")] = row;
    }
  }
  return rows;
}

export async function paramNavigation(dir, origin) {
  const { chromium } = await import(pathToFileURL(resolve(dir, "node_modules/playwright/index.mjs")).href);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const tab = await context.newPage();
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
    tab.on("console", message => { if (/hydrat|did not match|minified react/i.test(message.text())) errors.push(message.text()); });
    await tab.goto(origin);
    await tab.waitForFunction(() => document.documentElement.dataset.hydrated === "yes");
    await tab.evaluate(() => { window.__fixtureNav = true; });
    await tab.getByRole("link", { name: "Navigate" }).click();
    // The URL the link requests is a row too: a link that spells it otherwise (`..%252F..`) isn't this navigation.
    await tab.waitForURL((url) => url.pathname !== "/", { timeout: 15000 }).catch(() => {});
    const reached = await tab.evaluate(() => location.pathname);
    if (reached !== browserTo) return { reached, errors };
    // A navigation that renders no page is a row of its own (what the URL and the document show), not a crash.
    const rendered = await tab.locator("#page").waitFor({ state: "attached", timeout: 15000 }).then(() => true, () => false);
    if (!rendered) return {
      rendered: false,
      sameDocument: await tab.evaluate(() => window.__fixtureNav === true),
      path: await tab.evaluate(() => location.pathname),
      // TanStack's error UI (vite dev opens its details; the built server keeps them behind "Show Error").
      shown: ((text) => (text.startsWith("Something went wrong!") ? "Something went wrong!" : text.slice(0, 200)))(
        (await tab.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").trim()),
      errors,
    };
    const snapshot = await tab.evaluate(() => ({
      sameDocument: window.__fixtureNav === true,
      path: location.pathname,
      page: JSON.parse(document.querySelector("#page").dataset.value),
      layout: JSON.parse(document.querySelector("#layout").dataset.value),
      hooks: JSON.parse(document.querySelector("#hooks").dataset.value),
      metadata: JSON.parse(decodeURIComponent(document.title)),
    }));
    assert.deepEqual(errors, []);
    return snapshot;
  } finally {
    await browser.close();
  }
}

/** Each answer that differs between two tables (paramTable + paramNavigation), as `"<row> <field>": "<next> → <ours>"`. */
export function paramDifferences(next, ours) {
  const out = {};
  const walk = (path, a, b) => {
    const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    if (plain(a) || plain(b)) {
      for (const key of new Set([...Object.keys(plain(a) ? a : {}), ...Object.keys(plain(b) ? b : {})]))
        walk(path ? path + " " + key : key, plain(a) ? a[key] : undefined, plain(b) ? b[key] : undefined);
      return;
    }
    const [x, y] = [JSON.stringify(a) ?? "undefined", JSON.stringify(b) ?? "undefined"];
    if (x !== y) out[path] = x + " → " + y;
  };
  walk("", next, ours);
  return out;
}

// node tests/tools/param-encoding.mjs <dir> [--reuse]: Next.js's table. With --migrated: the fixture migrated and
// built there (or --reuse an existing build), served by the built server, or with --dev by vite dev.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const dir = process.argv[2];
  const migrated = process.argv.includes("--migrated");
  if (!process.argv.includes("--reuse")) {
    writeParamFixture(dir);
    if (migrated) {
      run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
      buildMigrated(dir);
    } else buildNext(dir);
    run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
  }
  const framework = !migrated ? "next" : process.argv.includes("--dev") ? "dev" : "start";
  const baseline = await withBuiltServer(dir, { framework, exactNextNetwork: !migrated }, async origin => ({
    rows: await paramTable(origin, migrated),
    navigation: await paramNavigation(dir, origin),
  }));
  process.stdout.write(JSON.stringify(baseline, null, 2) + "\n");
}

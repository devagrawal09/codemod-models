// node tests/tools/static-headers/rules.mjs <package dir> <next|start|both> <out.json>
// next.config headers() on public files, a build asset and a page: what each server sends, with and without
// basePath. For the migrated app: the built server, a copy of .output elsewhere, and vite dev.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [pkgArg, which = "both", outArg = "public-headers.json"] = process.argv.slice(2);
const pkg = resolve(pkgArg);
const { buildMigrated, buildNext, withBuiltServer, run } = await import(pathToFileURL(join(pkg, "tests/tools/built-fixture.mjs")).href);

const config = (basePath) => `module.exports = {\n${basePath ? `  basePath: "${basePath}",\n` : ""}  async headers() {\n    return [\n      { source: "/:path*", headers: [{ key: "x-sec", value: "on" }, { key: "Content-Security-Policy", value: "default-src 'self'" }, { key: "X-Frame-Options", value: "DENY" }] },\n      { source: "/:path*", has: [{ type: "header", key: "x-want" }], missing: [{ type: "header", key: "x-skip" }], headers: [{ key: "x-has", value: "yes" }] },\n      { source: "/logo.svg", headers: [{ key: "Cache-Control", value: "public, max-age=123" }] },\n      { source: "/_next/static/:path*", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "x-static", value: "yes" }] },\n    ];\n  },\n};\n`;
const files = (basePath) => ({
  "package.json": JSON.stringify({ name: "public-headers", private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
  "app/page.tsx": `"use client";\nexport default function Page() { return <p>home</p>; }\n`,
  "next.config.js": config(basePath),
  "public/sw.js": "self.addEventListener('install', () => {});\n",
  "public/logo.svg": `<svg xmlns="http://www.w3.org/2000/svg"/>\n`,
  "public/offline.html": "<!doctype html><p>offline</p>\n",
  "public/banner.png": "PNG",
});
const KEYS = ["x-sec", "content-security-policy", "x-frame-options", "x-has", "cache-control", "x-static"];

async function probe(origin, base) {
  const home = await fetch(`${origin}${base || ""}/`);
  const html = await home.text();
  const asset = /\/_next\/static\/[^"'\s]+\.js/.exec(html)?.[0] ?? /\/(?:assets|_next)\/[^"'\s]+\.js/.exec(html)?.[0];
  const rows = [[`${base}/`], [`${base}/sw.js`], [`${base}/logo.svg`], [`${base}/offline.html`], [`${base}/banner.png`], [asset ? (asset.startsWith(base) ? asset : `${base}${asset}`) : `${base}/missing-asset`], [`${base}/logo.svg`, { "x-want": "1" }], [`${base}/logo.svg`, { "x-want": "1", "x-skip": "1" }]];
  const out = [];
  for (const [path, headers = {}] of rows) {
    const response = await fetch(origin + path, { headers, redirect: "manual" });
    await response.arrayBuffer();
    out.push({ path: path.replace(/\/[^/]+\.js$/, "/<asset>.js"), headers, status: response.status, ...Object.fromEntries(KEYS.map((key) => [key, response.headers.get(key)])) });
  }
  return out;
}

const result = {};
for (const basePath of ["", "/base"]) {
  const dir = mkdtempSync(join(tmpdir(), "public-headers-"));
  try {
    for (const [path, text] of Object.entries(files(basePath))) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    for (const framework of which === "both" ? ["next", "start"] : [which]) {
      const label = `${framework}${basePath ? " basePath" : ""}`;
      if (framework === "next") {
        buildNext(dir);
        await withBuiltServer(dir, { framework: "next" }, async (origin) => { result[label] = await probe(origin, basePath); });
        rmSync(join(dir, ".next"), { recursive: true, force: true });
      } else {
        buildMigrated(dir);
        await withBuiltServer(dir, { framework: "start" }, async (origin) => { result[label] = await probe(origin, basePath); });
        const copy = mkdtempSync(join(tmpdir(), "public-headers-output-"));
        try {
          cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
          await withBuiltServer(copy, { framework: "start" }, async (origin) => { result[`${label} isolated`] = await probe(origin, basePath); });
        } finally {
          rmSync(copy, { recursive: true, force: true });
        }
        await withBuiltServer(dir, { framework: "dev" }, async (origin) => { result[`${label} dev`] = await probe(origin, basePath); });
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
writeFileSync(resolve(outArg), JSON.stringify(result, null, 1));
for (const [label, rows] of Object.entries(result)) for (const row of rows) console.log(label.padEnd(22), JSON.stringify(row));

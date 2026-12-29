// node tests/tools/static-headers/answers.mjs <package dir> <next|start|both> <out.json>
// next.config headers() on every way a static file is answered: HEAD, Range (206), a conditional request (304),
// compression, a directory index, a missing file, and a cookie-dependent rule (what Cache-Control and Vary say).
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [pkgArg, which = "both", outArg = "public-headers2.json"] = process.argv.slice(2);
const pkg = resolve(pkgArg);
const { buildMigrated, buildNext, withBuiltServer, run } = await import(pathToFileURL(join(pkg, "tests/tools/built-fixture.mjs")).href);

const files = {
  "package.json": JSON.stringify({ name: "public-headers2", private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
  "app/page.tsx": `export default function Page() { return <p>home</p>; }\n`,
  "next.config.js": `module.exports = {\n  async headers() {\n    return [\n      { source: "/:path*", headers: [{ key: "x-sec", value: "on" }] },\n      { source: "/logo.svg", has: [{ type: "cookie", key: "session" }], headers: [{ key: "x-variant", value: "signed-in" }] },\n    ];\n  },\n};\n`,
  "public/logo.svg": `<svg xmlns="http://www.w3.org/2000/svg"/>\n`,
  "public/banner.png": "PNG-0123456789",
  "public/big.txt": "x".repeat(20000),
  "public/docs/index.html": "<!doctype html><p>docs</p>\n",
};
const KEYS = ["x-sec", "x-variant", "cache-control", "vary", "etag", "last-modified", "content-encoding", "content-range", "content-length"];

async function probe(origin) {
  const out = [];
  const record = async (label, path, init = {}) => {
    const response = await fetch(origin + path, { redirect: "manual", ...init });
    await response.arrayBuffer();
    const row = { label, status: response.status, ...Object.fromEntries(KEYS.map((key) => [key, response.headers.get(key)])) };
    out.push(row);
    return response;
  };
  await record("GET", "/logo.svg");
  await record("HEAD", "/logo.svg", { method: "HEAD" });
  await record("Range", "/banner.png", { headers: { range: "bytes=0-3" } });
  const first = await fetch(origin + "/logo.svg");
  await first.arrayBuffer();
  const etag = first.headers.get("etag");
  const modified = first.headers.get("last-modified");
  await record("If-None-Match", "/logo.svg", { headers: etag ? { "if-none-match": etag } : {} });
  await record("If-Modified-Since", "/logo.svg", { headers: modified ? { "if-modified-since": modified } : {} });
  await record("gzip", "/big.txt", { headers: { "accept-encoding": "gzip, br" } });
  await record("dir /docs", "/docs");
  await record("dir /docs/", "/docs/");
  await record("dir index.html", "/docs/index.html");
  await record("missing", "/nope.png");
  await record("cookie", "/logo.svg", { headers: { cookie: "session=1" } });
  await record("no cookie", "/logo.svg");
  return out;
}

const result = {};
const dir = mkdtempSync(join(tmpdir(), "public-headers2-"));
try {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  for (const framework of which === "both" ? ["next", "start"] : [which]) {
    if (framework === "next") {
      buildNext(dir);
      await withBuiltServer(dir, { framework: "next" }, async (origin) => { result.next = await probe(origin); });
      rmSync(join(dir, ".next"), { recursive: true, force: true });
    } else {
      buildMigrated(dir);
      await withBuiltServer(dir, { framework: "start" }, async (origin) => { result.start = await probe(origin); });
      const copy = mkdtempSync(join(tmpdir(), "public-headers2-output-"));
      try {
        cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
        await withBuiltServer(copy, { framework: "start" }, async (origin) => { result["start isolated"] = await probe(origin); });
      } finally {
        rmSync(copy, { recursive: true, force: true });
      }
      await withBuiltServer(dir, { framework: "dev" }, async (origin) => { result["start dev"] = await probe(origin); });
    }
  }
} finally {
  writeFileSync(resolve(outArg), JSON.stringify(result, null, 1));
  rmSync(dir, { recursive: true, force: true });
}
for (const [label, rows] of Object.entries(result))
  for (const row of rows) console.log(label.padEnd(15), JSON.stringify(Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null))));

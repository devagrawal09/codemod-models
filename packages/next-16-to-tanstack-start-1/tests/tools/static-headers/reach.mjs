// node tests/tools/static-headers/reach.mjs <package dir> <label> <out.json>
// Which public-file spellings a migrated app without proxy.ts answers, and with what bytes: built and vite dev.
// Run with the package before and after a change; any row that differs is a finding. Only what's reachable is
// compared (status, Location, bytes, a hash): the headers a change means to add aren't differences. The same app
// with no headers() rules is replayed too, with every response header (but Date) recorded: with no rules a change
// must change nothing at all.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { request as httpRequest } from "node:http";

const [pkgArg, label = "run", outArg = "static-reach.json"] = process.argv.slice(2);
const pkg = resolve(pkgArg);
const { buildMigrated, withBuiltServer, run } = await import(pathToFileURL(join(pkg, "tests/tools/built-fixture.mjs")).href);

const files = {
  "package.json": JSON.stringify({ name: "static-reach", private: true, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
  "app/page.tsx": `export default function Page() { return <p>home</p>; }\n`,
  "next.config.js": `module.exports = {\n  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "x-sec", value: "on" }] }];\n  },\n};\n`,
  "public/logo.svg": `<svg xmlns="http://www.w3.org/2000/svg"/>\n`,
  "public/.secret": "DOTFILE-SECRET\n",
  "public/sub/.hidden.txt": "HIDDEN-SECRET\n",
  "public/docs/index.html": "<!doctype html><p>docs</p>\n",
  "public/a b.txt": "space\n",
  "public/café.txt": "cafe\n",
  "outside.txt": "OUTSIDE-SECRET\n",
};
const paths = [
  "/logo.svg", "/LOGO.svg", "/Logo.SVG", "/%6Cogo.svg", "/%6cogo.svg", "//logo.svg", "/logo.svg/", "/./logo.svg", "/x/../logo.svg",
  "/%2e/logo.svg", "/x/%2e%2e/logo.svg", "/x%2F..%2Flogo.svg", "/logo.svg%00", "/logo.svg%20", "/logo.svg.", "/logo.svg?x=1",
  "/.secret", "/%2esecret", "/sub/.hidden.txt", "/sub/%2Ehidden.txt", "/docs", "/docs/", "/docs/index.html", "/docs/INDEX.html",
  "/a%20b.txt", "/caf%C3%A9.txt", "/cafe%CC%81.txt", "/link.txt", "/outside.txt", "/..%2Foutside.txt", "/%2e%2e/outside.txt",
  "/public/logo.svg", "/@fs/etc/hosts", "/package.json", "/app/page.tsx", "/node_modules/.package-lock.json",
];

// Raw request paths (fetch would normalize dot segments).
function raw(origin, path, allHeaders) {
  const { hostname, port } = new URL(origin);
  return new Promise((done) => {
    const req = httpRequest({ hostname, port, path, method: "GET", agent: false }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const body = Buffer.concat(chunks);
        const headers = allHeaders ? Object.fromEntries(Object.entries(res.headers).filter(([key]) => key !== "date").map(([key, value]) => [key, key === "etag" || key === "last-modified" ? "(set: from the file's time)" : value]).sort(([a], [b]) => a.localeCompare(b))) : undefined;
        done({ headers, status: res.statusCode, location: res.headers.location ?? null, bytes: body.length, sha: createHash("sha1").update(body).digest("hex").slice(0, 10), secret: /SECRET/.test(body.toString()) });
      });
    });
    req.on("error", (error) => done({ error: String(error).slice(0, 80) }));
    req.end();
  });
}

const result = {};
const noRules = { ...files, "next.config.js": "module.exports = {};\n" };
for (const [app, appFiles] of [["rules", files], ["no-rules", noRules]]) {
  const dir = mkdtempSync(join(tmpdir(), "static-reach-"));
  try {
    for (const [path, text] of Object.entries(appFiles)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    symlinkSync("../outside.txt", join(dir, "public/link.txt"));
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    // Next.js 16.2 on the same fixture first (the rules app): the column the others are read against.
    if (app === "rules") {
      run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
      const rows = {};
      await withBuiltServer(dir, { framework: "next", exactNextNetwork: true }, async (origin) => {
        for (const path of paths) rows[path] = await raw(origin, path, false);
      });
      result["rules next"] = rows;
    }
    buildMigrated(dir);
    for (const framework of ["start", "dev"]) {
      const rows = {};
      await withBuiltServer(dir, { framework }, async (origin) => {
        for (const path of paths) rows[path] = await raw(origin, path, app === "no-rules");
      });
      result[`${app} ${framework}`] = rows;
    }
  } finally {
    writeFileSync(resolve(outArg), JSON.stringify(result, null, 1));
    rmSync(dir, { recursive: true, force: true });
  }
}
console.log(label, "done", Object.keys(result).join(","));

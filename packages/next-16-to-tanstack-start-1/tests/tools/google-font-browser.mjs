// Production browser comparison with a deterministic local Google response.
// Use a Chromium executable through CHROME; no Google service is contacted.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { run, withBuiltServer } from "./built-fixture.mjs";

assert.ok(process.env.CHROME, "set CHROME to an installed Chromium executable");
const workflow = fileURLToPath(new URL("../..", import.meta.url));
const cli = process.env.CODEMOD_CLI ?? resolve(workflow, "../../node_modules/.bin/codemod");
const work = mkdtempSync(join(tmpdir(), "self-hosted-font-"));
const path = "/fonts-demo";
const csp = "font-src 'self'; style-src 'self' 'unsafe-inline'";
const sheetUrl = "https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap";
const gstatic = "https://fonts.gstatic.com/s/inter/";
const lockfileInstall = ["install", "--no-audit", "--no-fund"];
const sheet = (latin, cyrillic) => `/* latin */
@font-face {
  font-family: 'Inter'; font-style: normal; font-weight: 100 900; font-display: swap;
  src: url(${latin}) format('woff2');
  unicode-range: U+0000-00FF;
}
/* cyrillic */
@font-face {
  font-family: 'Inter'; font-style: normal; font-weight: 100 900; font-display: swap;
  src: url(${cyrillic}) format('woff2');
  unicode-range: U+0400-045F;
}
`;

function prepare(dir) {
  mkdirSync(join(dir, "app"), { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({
    name: "self-hosted-font-fixture", private: true, type: "module",
    scripts: { dev: "next dev", build: "next build --webpack", start: "next start" },
    dependencies: { next: "16.4.6", react: "19.2.4", "react-dom": "19.2.4", geist: "1.7.2" },
    devDependencies: { playwright: "1.58.2", typescript: "6.0.2", "@types/node": "24.10.1", "@types/react": "19.2.7", "@types/react-dom": "19.2.3" },
  }, null, 2));
  writeFileSync(join(dir, "app/layout.tsx"), `import type { ReactNode } from "react";
import { Inter } from "next/font/google";
const letters = Inter({ subsets: ["latin"], adjustFontFallback: false });
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body className={letters.className}>{children}</body></html>;
}
`);
  writeFileSync(join(dir, "app/page.tsx"), `export default function Page() {
  return <span id="sample" style={{ fontSize: 32, fontWeight: 400 }}>Wide letters and words</span>;
}
`);
  writeFileSync(join(dir, "next.config.ts"), `export default {
  basePath: ${JSON.stringify(path)},
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: ${JSON.stringify(csp)} }] }];
  },
};
`);
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], strict: true, jsx: "react-jsx",
      module: "esnext", moduleResolution: "bundler", noEmit: true,
      noUncheckedIndexedAccess: true, skipLibCheck: true,
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"],
  }, null, 2));
  run(dir, "npm", lockfileInstall);
}

function packageFont(dir, family) {
  const require = createRequire(join(dir, "package.json"));
  const file = require.resolve(`geist/font/${family}`);
  const prefix = family === "sans" ? "geist-sans/Geist" : "geist-mono/GeistMono";
  return resolve(file, `../fonts/${prefix}-Variable.woff2`);
}

function environment(vars, action) {
  const saved = Object.fromEntries(Object.keys(vars).map(name => [name, process.env[name]]));
  Object.assign(process.env, vars);
  try { return action(); }
  finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

async function observe(dir, framework) {
  const require = createRequire(join(dir, "package.json"));
  const { chromium } = require("playwright");
  return withBuiltServer(dir, { framework, ready: path }, async (origin, { firstResponse }) => {
    assert.equal(firstResponse.status, 200);
    assert.equal(firstResponse.headers.get("content-security-policy"), csp);
    const browser = await chromium.launch({
      executablePath: process.env.CHROME,
      args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"],
    });
    try {
      const page = await browser.newPage();
      const outside = [];
      const requestedFonts = [];
      await page.route("**/*", route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin) {
          outside.push(url.href);
          return route.abort();
        }
        if (request.resourceType() === "font") requestedFonts.push(url.pathname);
        return route.continue();
      });
      await page.goto(`${origin}${path}`, { waitUntil: "load" });
      const measured = await page.locator("#sample").evaluate(async node => {
        const computed = getComputedStyle(node);
        const family = computed.fontFamily.split(",")[0];
        const faces = await document.fonts.load(`400 32px ${family}`, node.textContent);
        await document.fonts.ready;
        return {
          loaded: faces.map(face => face.status),
          width: node.getBoundingClientRect().width,
          preloads: [...document.querySelectorAll('link[rel="preload"][as="font"]')]
            .map(link => new URL(link.href).pathname),
        };
      });
      assert.deepEqual(outside, [], "must not attempt any outside host");
      assert.deepEqual(measured.loaded, ["loaded"]);
      assert.equal(measured.preloads.length, 1, "only the chosen Latin subset is preloaded");
      assert.match(measured.preloads[0], /^\/fonts-demo\/_next\/static\/media\/[^/]+\.woff2$/);
      assert.deepEqual([...new Set(requestedFonts)], measured.preloads);
      const response = await fetch(origin + measured.preloads[0]);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /font\/woff2/);
      assert.match(response.headers.get("cache-control") ?? "", /max-age=31536000.*immutable/);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), readFileSync(packageFont(dir, "sans")));
      return { width: measured.width, requested: requestedFonts.length, loaded: measured.loaded[0] };
    } finally {
      await browser.close();
    }
  });
}

try {
  const source = join(work, "source");
  prepare(source);
  const mock = join(work, "next-font-response.cjs");
  writeFileSync(mock, `module.exports = ${JSON.stringify({
    [sheetUrl]: sheet(packageFont(source, "sans"), packageFont(source, "mono")),
  })};\n`);
  environment({ NEXT_FONT_GOOGLE_MOCKED_RESPONSES: mock }, () => run(source, "npm", ["run", "build"]));
  const original = await observe(source, "next");
  rmSync(source, { recursive: true, force: true });

  const target = join(work, "target");
  prepare(target);
  run(target, cli, ["workflow", "run", "-w", workflow, "-t", target, "--allow-dirty",
    "--no-interactive", "--disable-analytics", "--param", "install=false", "--param", "finalize=false"]);
  run(target, "npm", lockfileInstall);
  const fetchStub = join(work, "google-fetch.mjs");
  writeFileSync(fetchStub, `import { readFileSync } from "node:fs";
const local = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  if (url.hostname === "127.0.0.1") return local(input, init);
  if (init?.redirect !== "error") throw new Error("Expected Google redirects to be disabled");
  if (url.href === ${JSON.stringify(sheetUrl)}) return new Response(${JSON.stringify(sheet(`${gstatic}latin.woff2`, `${gstatic}cyrillic.woff2`))});
  if (url.href === ${JSON.stringify(`${gstatic}latin.woff2`)}) return new Response(readFileSync(${JSON.stringify(packageFont(target, "sans"))}));
  if (url.href === ${JSON.stringify(`${gstatic}cyrillic.woff2`)}) return new Response(readFileSync(${JSON.stringify(packageFont(target, "mono"))}));
  throw new Error("Unexpected outbound request: " + url.href);
};
`);
  environment({ NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${fetchStub}`.trim() },
    () => run(target, process.execPath, ["node_modules/vite/bin/vite.js", "build"]));
  run(target, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"]);
  // Stronger index-signature checks for the new plugin, not the unrelated
  // existing route code (which accesses index-only metadata fields by dot).
  writeFileSync(join(target, "tsconfig.font-plugin.json"), JSON.stringify({
    extends: "./tsconfig.json", compilerOptions: { noPropertyAccessFromIndexSignature: true },
    include: [], files: ["src/start/google-fonts.ts", "src/start/google-font-preloads.ts"],
  }));
  run(target, process.execPath, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.font-plugin.json"]);
  const migrated = await observe(target, "start");
  assert.deepEqual(migrated, original, "rendered width and font load count match at the same CSP");
  console.log(JSON.stringify({ original, migrated }, null, 2));
} finally {
  rmSync(work, { recursive: true, force: true });
}

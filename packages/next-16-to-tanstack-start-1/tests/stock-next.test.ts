import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { earlyRedirectCases, earlyRedirectConfig } from "./early-redirect-inputs.ts";
// @ts-expect-error existing JavaScript fixture harness
import { withBuiltServer } from "./tools/built-fixture.mjs";

const require = createRequire(import.meta.url);
const repo = fileURLToPath(new URL("../../../", import.meta.url));
const sourceOnly = { skip: !process.env.NEXT_START_STOCK && "set NEXT_START_STOCK=1; requires pinned Next and React already available", timeout: 90_000 };
const stockVersion = "16.2.0";

test("Next font source control: downloaded bytes are emitted locally; fallback metrics respect the option", () => {
  const dir = mkdtempSync(join(tmpdir(), "stock-font-"));
  try {
    const mock = join(dir, "google-response.cjs");
    // Real loader, deterministic transport data. We test the loader's delivery path and metric choice, not font parsing.
    const asset = "https://fonts.gstatic.com/label.woff2";
    writeFileSync(mock, `module.exports = ${JSON.stringify({
      "https://fonts.googleapis.com/css2?family=Lora:wght@600&display=swap":
        `/* latin */\n@font-face { font-family: 'Lora'; font-weight: 600; src: url(${asset}) format('woff2'); }`,
    })};`);
    const loader = require.resolve("next/dist/compiled/@next/font/dist/google/loader.js");
    assert.equal(require("next/package.json").version, stockVersion);
    const result = spawnSync(process.execPath, ["--input-type=commonjs", "-e", `
      const assert = require("node:assert/strict");
      const load = require(${JSON.stringify(loader)}).default;
      (async () => {
        for (const adjust of [true, false]) {
          let emitted = 0;
          const result = await load({
            functionName: "Lora", data: [{ subsets: ["latin"], weight: "600", variable: "--fixture-label-font", adjustFontFallback: adjust }],
            isDev: false, isServer: true,
            emitFontFile(bytes, ext, preload, metrics) {
              emitted++;
              assert.equal(bytes.toString("utf8"), ${JSON.stringify(asset)});
              assert.equal(ext, "woff2");
              assert.equal(preload, true);
              assert.equal(metrics, adjust);
              return "/_next/static/media/local-label.woff2";
            }
          });
          assert.equal(emitted, 1);
          assert.match(result.css, /url\\(\\/_next\\/static\\/media\\/local-label\\.woff2\\)/);
          assert.doesNotMatch(result.css, /fonts\\.gstatic\\.com/);
          assert.equal(result.variable, "--fixture-label-font");
          if (adjust) assert.match(result.adjustFontFallback?.sizeAdjust ?? "", /^\\d+(?:\\.\\d+)?%$/);
          else assert.equal(result.adjustFontFallback, undefined);
        }
      })().catch(error => { console.error(error); process.exitCode = 1; });
    `], { encoding: "utf8", timeout: 20_000, env: { ...process.env, NEXT_FONT_GOOGLE_MOCKED_RESPONSES: mock } });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function stockApp(
  files: Record<string, string>,
  config: string,
  ready: string,
  check: (origin: string, serverLog: () => string) => Promise<void>,
) {
  // Turbopack needs the app and its already-installed dependencies in one root.
  const scratch = join(repo, ".scratch");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, "stock-next-"));
  const pkg = (name: string) => require.resolve(`${name}/package.json`);
  const put = (file: string, text: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  try {
    const dependencies = Object.fromEntries(["next", "react", "react-dom", "styled-jsx"].map(name =>
      [name, (require(pkg(name)) as { version: string }).version]));
    assert.equal(dependencies.next, stockVersion);
    mkdirSync(join(root, "node_modules"));
    for (const name of Object.keys(dependencies))
      symlinkSync(dirname(pkg(name)), join(root, "node_modules", name), "dir");
    put("package.json", JSON.stringify({ type: "module", dependencies }));
    put("next.config.mjs", `const options = ${config};
export default { ...options, turbopack: { root: ${JSON.stringify(repo)}, ...options.turbopack } };`);
    for (const [file, text] of Object.entries(files)) put(file, text);
    let serverLog = "";
    await withBuiltServer(root, {
      framework: "next-dev", ready, onServerOutput: (chunk: string) => { serverLog += chunk; },
    }, (origin: string) => check(origin, () => serverLog));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const layout = "export default function Layout({ children }) { return <html lang=\"en\"><body>{children}</body></html>; }";
const page = "export default function Page() { return <p>STOCK_HOME</p>; }";

test("Next HTTP source control: scoped and unscoped siblings, aliases, live route and server component", sourceOnly, async () => {
  const files = {
    "app/layout.jsx": layout.replace("<body>{children}</body>", "<body><StyleWitness>{children}</StyleWitness></body>"),
    "app/page.jsx": `import { connection } from "next/server";
import { Ticket } from "./ticket";
import swatch from "@fixture/swatch";
import shape from "@fixture/shape";
export default async function Home() {
  await connection();
  return <><p className="stamp">Outside</p><p>{swatch} {shape}</p><Ticket /></>;
}`,
    "app/echo/route.js": `import { connection as waitForRequest } from "next/server";
export async function GET() { await waitForRequest(); return new Response("LIVE_HANDLER"); }
`,
    "app/ticket.jsx": `"use client";
export function Ticket() {
  return <section><p className="stamp">Inside</p>
    <style jsx>{\`.stamp:hover { color: rgb(19, 71, 113); }\`}</style>
  </section>;
}`,
    "app/registry.jsx": `"use client";
import { useState } from "react";
import { StyleRegistry, createStyleRegistry } from "styled-jsx";
import { useServerInsertedHTML } from "next/navigation";
export function StyleWitness({ children }) {
  const [styles] = useState(() => createStyleRegistry());
  useServerInsertedHTML(() => { const result = styles.styles(); styles.flush(); return <>{result}</>; });
  return <StyleRegistry registry={styles}>{children}</StyleRegistry>;
}`,
    "design/swatch.mjs": 'export default "CERULEAN_SWATCH";',
    "design/shape.mjs": 'export default "SPREAD_ALIAS";',
  };
  files["app/layout.jsx"] = `import { StyleWitness } from "./registry";\n${files["app/layout.jsx"]}`;
  await stockApp(files, `(() => {
    const palette = { resolveAlias: { "@fixture/swatch": "./design/swatch.mjs" } };
    return { turbopack: { ...palette, resolveAlias: { ...palette.resolveAlias, "@fixture/shape": "./design/shape.mjs" } } };
  })()`, "/", async origin => {
    const res = await fetch(origin);
    const html = await res.text();
    assert.equal(res.status, 200, html.slice(0, 300));
    assert.match(html, /CERULEAN_SWATCH/);
    assert.match(html, /SPREAD_ALIAS/);
    assert.match(html, /<p class="stamp">Outside<\/p>/);
    const inside = /<p class="([^"]+)">Inside<\/p>/.exec(html)?.[1] ?? "";
    const scoped = inside.split(/\s+/).find(name => name.startsWith("jsx-"));
    assert.ok(scoped && inside.split(/\s+/).includes("stamp"), "scope follows the interior class only");
    const styles = [...html.matchAll(/<style\b[^>]*>([^<]+)<\/style>/g)].map(([, css]) => css ?? "");
    assert.ok(styles.some(css => css.includes(`.${scoped}`) && /#134771|rgb\(\s*19,\s*71,\s*113\s*\)/i.test(css)),
      `SSR registry contains the scoped CSS, got ${JSON.stringify(styles)}`);
    const echo = await fetch(`${origin}/echo`);
    assert.equal(echo.status, 200);
    assert.equal(await echo.text(), "LIVE_HANDLER");
  });
});

test("Next HTTP source control: pure list spread and string pipeline select the authored convention files", sourceOnly, async () => {
  await stockApp({
    "app/layout.entry.jsx": layout,
    "app/page.entry.jsx": page,
    "proxy.entry.js": `export default function proxy() { return new Response("CUSTOM_PROXY"); }
export const config = { matcher: ["/boundary"] };`,
    "proxy.js": `export function proxy() { return new Response("OTHER_PROXY"); }`,
    "instrumentation.entry.js": `export function register() { console.log("CUSTOM_REGISTRATION"); }`,
    "instrumentation.js": `export function register() { console.log("OTHER_REGISTRATION"); }`,
  }, `(() => {
    const files = ["entry.jsx"];
    const labels = " pebble, , clay ".split(",").map(part => part.trim()).filter(Boolean).join("|");
    return { pageExtensions: [...files, "entry.js"], env: { FIXTURE_LABELS: labels } };
  })()`, "/", async (origin, logs) => {
    const main = await fetch(origin);
    const html = await main.text();
    assert.equal(main.status, 200, html.slice(-2500));
    assert.match(html, /STOCK_HOME/);
    const boundary = await fetch(`${origin}/boundary`);
    assert.equal(boundary.status, 200);
    assert.equal(await boundary.text(), "CUSTOM_PROXY");
    assert.match(logs(), /CUSTOM_REGISTRATION/);
    assert.doesNotMatch(logs(), /OTHER_REGISTRATION/);
  });
});

for (const authored of [false, true]) {
  test(`Next HTTP source control: ${authored ? "authored" : "framework"} root 404`, sourceOnly, async () => {
    await stockApp({
      "app/layout.jsx": layout,
      "app/page.jsx": page,
      ...(authored ? { "app/not-found.jsx": `export default function Missing() { return <h1>FIREFLY_MISSING</h1>; }` } : {}),
    }, "{}", "/", async origin => {
      const res = await fetch(`${origin}/no-such-chapter`);
      assert.equal(res.status, 404);
      const html = await res.text();
      assert.match(html, authored ? /FIREFLY_MISSING/ : /This page could not be found/);
      if (authored) assert.doesNotMatch(html, />This page could not be found\.<\/h2>/);
    });
  });
}

test("Next HTTP source control: observe header matching on the redirect source and stock 308 policy separately", sourceOnly, async () => {
  await stockApp({
    "app/layout.jsx": layout,
    "app/folio/page.jsx": page,
  }, `{ basePath: ${JSON.stringify(earlyRedirectConfig.basePath)}, headers: async () => ${JSON.stringify(await earlyRedirectConfig.headers())} }`,
  "/library/folio", async origin => {
    for (const label of ["green", "purple"]) {
      const response = await fetch(`${origin}/library/folio?edition=2`, { headers: { "x-canary-label": label } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-collection"), "folio");
      assert.equal(response.headers.get("x-label-match"), label === "green" ? "green-only" : null);
      assert.equal(response.headers.get("x-other-collection"), null);
      await response.arrayBuffer();
    }
    for (const [path, label] of earlyRedirectCases) {
      const response = await fetch(new URL(path, origin), { redirect: "manual", headers: { "x-canary-label": label } });
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), path.replace(/\/\?/, "?"), "stock slash redirect leaves hex spelling");
      // Next 16.2 drops the configured bag on this early return. The target test deliberately
      // checks the stronger rule rather than calling it source parity or copying the drop.
      for (const key of ["x-collection", "x-label-match", "x-other-collection"])
        assert.equal(response.headers.get(key), null, `${path} in stock Next`);
      await response.arrayBuffer();
    }
  });
});

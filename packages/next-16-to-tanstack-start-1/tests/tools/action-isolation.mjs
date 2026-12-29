import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { migrateFixture, run, withBuiltServer } from "./built-fixture.mjs";

const dir = mkdtempSync(join(tmpdir(), "next-start-action-isolation-"));
const write = (file, text) => {
  const target = join(dir, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
};
const marker = name => `PRIVATE_ACTION_CANARY_${name}`;
const sideEffect = name => `console.info(${JSON.stringify(marker(name))});`;
const rows = {
  constant: `const value = (() => { ${sideEffect("CONSTANT")} return 1; })();
    export async function run() { return value; }`,
  statement: `${sideEffect("STATEMENT")} export async function run() { return 1; }`,
  body: `export async function run() { ${sideEffect("BODY")} return 1; }`,
  imports: `import "fixture-server-package"; import { value } from "../private/helper";
    console.info(value); export async function run() { return value.length > 0 ? 1 : 0; }`,
  marked: `import { value } from "fixture-server-package/marked";
    export async function run() { console.info(value); return 1; }`,
  default: `export default async () => { ${sideEffect("DEFAULT")} return 1; };`,
  alias: `async function original() { ${sideEffect("ALIAS")} return 1; } export { original as run };`,
  reexport: `export { run } from "../private/forward";`,
  shared: `${sideEffect("SHARED")} let calls = 0;
    export async function run(track = false) { return track ? ++calls : 1; }`,
  // Invalid in Next: even an unsupported runtime export must not escape the facade.
  nonaction: `export class PrivateSetting { read() { return "${marker("NONACTION")}"; } }
    export async function run() { return 1; }`,
};
const privateMarkers = ["CONSTANT", "STATEMENT", "BODY", "PACKAGE", "MARKED_PACKAGE", "HELPER", "DEFAULT", "ALIAS", "REEXPORT", "SHARED", "NONACTION", "PAGE_DATA"];
const title = "use-server action implementations never ship in public assets";
const configs = [false, true].flatMap(verbatimModuleSyntax =>
  [false, true].map(isolatedModules => ({ verbatimModuleSyntax, isolatedModules })));
// The fixture uses TypeScript 5.9; importsNotUsedAsValues and preserveValueImports
// were removed in 5.5. verbatimModuleSyntax is their supported replacement.
const viteBuild = ["node_modules/vite/bin/vite.js", "build"];
try {
  write("package.json", JSON.stringify({
    name: "action-isolation-fixture", private: true, type: "module",
    dependencies: {
      next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7",
      playwright: "1.65.1", "fixture-server-package": "file:./fixture-server-package",
      "server-only": "0.0.1",
    },
  }));
  write("fixture-server-package/package.json", JSON.stringify({
    name: "fixture-server-package", version: "1.0.0", type: "module",
    exports: { ".": "./index.js", "./marked": "./marked.js" },
  }));
  write("fixture-server-package/index.js", sideEffect("PACKAGE"));
  write("fixture-server-package/marked.js", `import "server-only"; export const value = ${JSON.stringify(marker("MARKED_PACKAGE"))};`);
  write("app/private/helper.ts", `export const value = ${JSON.stringify(marker("HELPER"))};`);
  write("app/private/forward.ts", `export async function run() { ${sideEffect("REEXPORT")} return 1; }`);
  for (const [name, source] of Object.entries(rows)) write(`app/actions/${name}.ts`, `"use server";\n${source}`);
  write("app/layout.tsx", `export default function Layout({ children }) { return <html><body>{children}</body></html>; }`);
  write("app/page.tsx", `import Buttons from "./buttons";
    import { run } from "./actions/shared";
    export default async function Page() {
      ${sideEffect("PAGE_DATA")}
      return <main><p>server result: {await run()}</p><Buttons /></main>;
    }`);
  write("app/buttons.tsx", `"use client"; import { useEffect, useState } from "react";
    ${Object.keys(rows).map(name => `import ${name === "default" ? "by_default" : name === "nonaction" ? "* as nonactions" : `{ run as by_${name} }`} from "./actions/${name}";`).join("\n")}
    async function by_nonaction() {
      if (Object.keys(nonactions).some(name => name !== "run")) throw new Error("non-action exported");
      return nonactions.run();
    }
    export default function Buttons() {
      const [result, setResult] = useState(0);
      const [hydrated, setHydrated] = useState(false);
      useEffect(() => setHydrated(true), []);
      return <>
        ${Object.keys(rows).map(name => `<button disabled={!hydrated} onClick={async () => setResult(result + await by_${name}(${name === "shared" ? "true" : ""}))}>${name}</button>`).join("\n")}
        <output aria-label="action count">{result}</output>
      </>;
    }`);
  run(dir, "npm", ["install", "--no-fund", "--no-audit"]);
  migrateFixture(dir);
  run(dir, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
  const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright/index.mjs")).href);
  for (const config of configs) {
    const label = JSON.stringify(config);
    write("tsconfig.json", JSON.stringify({
      compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", ...config },
    }));
    rmSync(join(dir, ".output"), { recursive: true, force: true });
    console.log(`Checking ${label}`);
    run(dir, process.execPath, viteBuild);
    await checkBuild(chromium);
    console.log(`PASS: ${label}`);
  }

  // Unlike an action reference, an ordinary browser import of a marked module must fail.
  write("app/private/marked.ts", `import "server-only"; export const label = "not a client dependency";`);
  const buttons = readFileSync(join(dir, "app/buttons.tsx"), "utf8");
  write("app/buttons.tsx", buttons.replace('import { useEffect', 'import { label } from "./private/marked"; import { useEffect')
    .replace("<output", "<i>{label}</i><output"));
  const rejected = spawnSync(process.execPath, viteBuild, { cwd: dir, encoding: "utf8", timeout: 120_000 });
  assert.equal(rejected.status, 1, `a direct client import of a server-only dependency must fail the build: ${rejected.error ?? rejected.signal ?? rejected.status}`);
  assert.match(rejected.stdout + rejected.stderr, /server-only/);
  assert.match(rejected.stdout + rejected.stderr, /app\/private\/marked\.ts/);
  console.log(`PASS: ${title}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

async function checkBuild(chromium) {
  const publicRoot = join(dir, ".output/public");
  const files = readdirSync(publicRoot, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  assert.ok(files.some(file => file.name.endsWith(".js")), "scanned emitted browser files");
  const leaks = [];
  for (const file of files) {
    const bytes = readFileSync(join(file.parentPath, file.name));
    for (const name of privateMarkers) if (bytes.includes(marker(name))) leaks.push(`${file.name}: ${name}`);
  }
  assert.deepEqual(leaks, [], title);

  const packedServer = readFileSync(join(dir, ".output/server/index.mjs"), "utf8");
  for (const name of Object.keys(rows)) {
    const binding = name === "default" ? "default" : "run";
    // Check the action-to-page literal, not merely that the build contains an
    // action function or calls the Nitro plugin which hands over the map.
    assert.match(packedServer,
      new RegExp(`["']app/actions/${name}\\.ts#${binding}\\$fn["']\\s*:\\s*\\[\\s*["']src/routes/index\\.tsx["']`),
      `packed page map must associate ${name} with the fixture page`);
  }

  await withBuiltServer(dir, { framework: "start" }, async origin => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ serviceWorkers: "block" });
      await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.routeWebSocket("**/*", socket => new URL(socket.url()).host === new URL(origin).host ? socket.connectToServer() : socket.close());
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => {
        if (message.type() === "error" || privateMarkers.some(name => message.text().includes(marker(name)))) errors.push(message.text());
      });
      assert.equal((await page.goto(origin))?.status(), 200);
      await page.getByText("server result: 1", { exact: true }).waitFor({ timeout: 5000 });
      let count = 0;
      // The second RPC must see the first call's module-level mutation.
      for (const name of [...Object.keys(rows), "shared"]) {
        const response = page.waitForResponse(res =>
          res.request().method() === "POST" && new URL(res.url()).pathname.startsWith("/_serverFn/"), { timeout: 5000 });
        await page.getByRole("button", { name, exact: true }).click();
        assert.equal((await response).status(), 200, `${name} reached the server`);
        count += name === "shared" && count === Object.keys(rows).length ? 2 : 1;
        await page.waitForFunction(value => document.querySelector("output")?.textContent === value, String(count), { timeout: 5000 });
      }
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

}

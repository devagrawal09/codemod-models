// Setup adapters for parity tools that also accept externally prepared fixtures.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, run, withBuiltServer } from "./built-fixture.mjs";
import { pkg, tools } from "./suite-plan.mjs";

const [command, side] = process.argv.slice(2);
const { SUITE_STATE: state, SUITE_EVIDENCE: evidence } = process.env;
assert.ok(state && evidence, "run this setup adapter through run-suite.mjs");
const work = tmpdir();
const { devDependencies } = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
const node = (cwd, file, args = []) => run(cwd, process.execPath, [file, ...args]);
const npm = (cwd, args) => run(cwd, "npm", args);
const write = (file, contents) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof contents === "string" ? contents : `${JSON.stringify(contents)}\n`);
};
const prepare = (dir, dependencies) => {
  write(join(dir, "package.json"), { private: true, type: "module", dependencies });
  npm(dir, ["install", "--no-audit", "--no-fund"]);
};
const dep = (names) => Object.fromEntries(names.map((name) => [name, devDependencies[name]]));
const nextDeps = { ...dep(["next", "react", "react-dom", "@types/react", "@types/react-dom"]),
  typescript: "5.9.3", "@types/node": "24.10.1" };

if (command === "browser") {
  const prefix = join(state, "playwright");
  prepare(prefix, { playwright: "1.65.1" });
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(state, "browsers");
  const cli = join(prefix, "node_modules/playwright/cli.js");
  node(prefix, cli, ["install", "chromium", "--only-shell"]);
  const module = join(prefix, "node_modules/playwright/index.mjs");
  const { chromium } = await import(pathToFileURL(module).href);
  const client = await chromium.launch();
  console.log(`Chromium ${client.version()} launched`);
  await client.close();
  // --only-shell installs the same browser launch() defaults to. Use that
  // exact executable for the tools that call Chromium directly.
  const shell = chromium.executablePath().replace(/chromium-(\d+)\/[^/]+\/[^/]+$/, "chromium_headless_shell-$1/chrome-headless-shell-linux64/chrome-headless-shell");
  const CHROME = process.env.CHROME ?? shell;
  const fonts = "/usr/share/fonts/truetype/dejavu";
  const env = {
    CHROME, CHROMIUM_PATH: CHROME,
    FONT_PREFIX_TTF: process.env.FONT_PREFIX_TTF ?? join(fonts, "DejaVuSansMono.ttf"),
    FONT_BODY_TTF: process.env.FONT_BODY_TTF ?? join(fonts, "DejaVuSerif.ttf"),
    FONT_PREFIX_POSTSCRIPT: process.env.FONT_PREFIX_POSTSCRIPT ?? "DejaVuSansMono",
    FONT_BODY_POSTSCRIPT: process.env.FONT_BODY_POSTSCRIPT ?? "DejaVuSerif",
    PLAYWRIGHT_MODULE: module, COOKIE_PLAYWRIGHT: module,
    PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH, FORMS_TOOLS: prefix,
  };
  for (const name of ["CHROME", "FONT_PREFIX_TTF", "FONT_BODY_TTF"]) {
    assert.ok(existsSync(env[name]), `set ${name} to an installed file for the browser suite`);
  }
  for (const name of ["FONT_PREFIX_POSTSCRIPT", "FONT_BODY_POSTSCRIPT"]) {
    assert.ok(env[name]?.trim(), `set ${name} to a nonempty PostScript name`);
  }
  // The multiple-document probe takes a tools directory, not a browser
  // environment variable. Point its expected launcher at the checked binary.
  const launcher = join(prefix, "chromium");
  if (!existsSync(launcher)) symlinkSync(CHROME, launcher, "file");
  assert.equal(realpathSync(launcher), realpathSync(CHROME), "browser tool launcher points at another executable");
  run(prefix, CHROME, ["--version"]);
  write(join(state, "browser.json"), env);
} else if (command === "intl-tarball") {
  const dir = join(state, "intl");
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, "next-intl-4.3.12.tgz");
  if (!existsSync(archive)) npm(dir, ["pack", "next-intl@4.3.12", "--ignore-scripts"]);
  assert.equal(createHash("sha512").update(readFileSync(archive)).digest("base64"),
    "yAmrQ3yx0zpNva/knniDvam3jT2d01Lv2aRgRxUIDL9zm9O4AsDjWbDIxX13t5RNf0KVnKkxH+iRcqEAmWecPg==",
    "pinned next-intl fixture tarball integrity");
} else if (command === "native-optionals" || command === "pages-api") {
  if (command === "native-optionals") run(pkg, process.env.CC || "cc", ["--version"]);
  const start = join(work, "start-deps");
  const manifest = readFileSync(join(pkg, "migration/manifests.ts"), "utf8");
  const version = (key) => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const values = new Set(Array.from(manifest.matchAll(new RegExp(`^\\s*${escaped}: "(\\d+\\.\\d+\\.\\d+(?:[-+][\\w.-]+)?)"`, "gm")), (m) => m[1]));
    assert.equal(values.size, 1, `expected a single pinned version of ${key}`);
    return [...values][0];
  };
  prepare(start, {
    ...Object.fromEntries(["vite", "nitro", '"@vitejs/plugin-react"'].map((name) => [name.replaceAll('"', ""), version(name)])),
    ...dep(["@tanstack/react-start", "react", "react-dom", "@types/react", "@types/react-dom", "srvx"]),
    "@tanstack/react-router": "1.170.46", "@tanstack/react-router-ssr-query": "1.167.3",
    "@tanstack/react-query": "5.108.7", "@vitejs/plugin-rsc": "0.5.41",
    typescript: "5.9.3", "@types/node": "24.10.1", isbot: "5.2.6",
  });
  cpSync(join(start, "package-lock.json"), join(evidence, "start-lock.json"));
  if (command === "native-optionals") {
    node(pkg, join(tools, "native-optionals-parity.mjs"), [join(work, "native"), join(start, "node_modules"), pkg, "green"]);
  } else {
    const next = join(work, "next-deps");
    prepare(next, nextDeps);
    cpSync(join(next, "package-lock.json"), join(evidence, "next-lock.json"));
    process.env.NEXT_MODULES = next;
    process.env.START_MODULES = start;
    node(pkg, join(tools, "pages-api-parity.mjs"), ["--json", join(evidence, "pages-api.json")]);
  }
} else if (command === "check-pages") {
  assert.ok(["next", "start"].includes(side));
  const dir = join(work, "check-pages");
  write(join(dir, "package.json"), {
    private: true, type: "module", dependencies: dep(["next", "react", "react-dom"]),
    devDependencies: Object.fromEntries(Object.entries(nextDeps).filter(([key]) => !["next", "react", "react-dom"].includes(key))),
  });
  write(join(dir, "app/layout.jsx"), `export default function Layout({children}) { return <html lang="en"><body>{children}</body></html> }\n`);
  write(join(dir, "app/page.jsx"), `import Link from "next/link"; export default function Home() { return <main>Home <Link href="/child">Child</Link></main> }\n`);
  write(join(dir, "app/child/page.jsx"), `import Link from "next/link"; export default function Child() { return <main>Child <Link href="/">Home</Link></main> }\n`);
  if (side === "next") buildNext(dir);
  else {
    npm(dir, ["install", "--no-audit", "--no-fund"]);
    buildMigrated(dir);
  }
  const report = join(evidence, "pages.json");
  await withBuiltServer(dir, { framework: side }, (origin) => {
    run(dir, process.execPath, ["--experimental-vm-modules", join(tools, "check-pages.mjs"),
      origin, "/", "/child", "/v2-missing-1", "--json", report]);
    assert.deepEqual(JSON.parse(readFileSync(report)).map((row) => row.status), [200, 200, 404], "document status");
  });
} else if (["request-connection", "intl-extension-boundary", "default-slash-order"].includes(command)) {
  const dir = join(work, "parity-app");
  cpSync(join(pkg, "tests/fixtures", command), dir, { recursive: true });
  if (command === "intl-extension-boundary") rmSync(join(dir, "control"), { recursive: true });
  else {
    const toolsDir = join(work, "npm-version");
    prepare(toolsDir, { npm: "10.9.9" });
    process.env.PATH = `${join(toolsDir, "node_modules/.bin")}:${process.env.PATH}`;
  }
  for (const framework of ["next", "start"]) {
    if (framework === "next") buildNext(dir);
    else {
      rmSync(join(dir, ".next"), { recursive: true, force: true });
      buildMigrated(dir);
      if (command === "request-connection") node(dir, "node_modules/typescript/bin/tsc", ["--noEmit"]);
    }
    await withBuiltServer(dir, { framework, ready: command === "default-slash-order" ? "/pond" : "/" }, async (origin) => {
      if (command === "default-slash-order") {
        process.env.BASE_URL = origin;
        node(dir, "check/probe.cjs");
      } else if (command === "request-connection") {
        for (const [marker, shade] of [["one", "amber"], ["two", "blue"]]) {
          const response = await fetch(`${origin}/api/pulse?marker=${marker}`, { headers: { "x-garden-shade": shade } });
          assert.equal(response.status, 200);
          assert.deepEqual(await response.json(), { marker, shade });
        }
      } else {
        const response = await fetch(`${origin}/`);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("x-orchard-middleware"), "ordinary");
        console.log(framework, "body marker:", (await response.text()).includes("Orchard"));
      }
    });
  }
} else {
  throw new Error(`unknown fixture adapter: ${command}`);
}

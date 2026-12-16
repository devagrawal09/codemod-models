// What the migration writes, checked by the tools that will read it: strict tsc and Node itself,
// not the text of the output.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

import { migrate } from "./harness.ts";

// The written modules import each other without extensions, as the app's bundler allows.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const require = createRequire(import.meta.url);
const TSC = join(dirname(require.resolve("typescript/package.json")), "bin", "tsc");
const NODE_TYPES = dirname(dirname(require.resolve("@types/node/package.json")));

/** The migrated app's files written to a fresh directory. */
function written(changes: Record<string, string | null>): string {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-generated-"));
  for (const [path, text] of Object.entries(changes)) {
    if (text === null) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

/** Strict tsc on one file of `dir` (and what it imports); its diagnostics, or "". */
function typecheck(dir: string, ...files: string[]): string {
  try {
    execFileSync(process.execPath, [TSC, "--noEmit", "--strict", "--skipLibCheck", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--jsx", "preserve", "--lib", "es2023,dom,dom.iterable", "--types", "node", "--typeRoots", NODE_TYPES, ...files.map(file => join(dir, file))], { cwd: dir, encoding: "utf8" });
    return "";
  } catch (error) {
    return String((error as { stdout?: string }).stdout ?? error);
  }
}

test("static and dynamic client layouts with required children and params typecheck under strict", async () => {
  const layout = (params: string) => `"use client";
export default function Layout({ children }: { children: React.ReactNode; params: Promise<${params}> }) {
  return <main>{children}</main>;
}`;
  const routes = [
    "src/routes/settings/route.tsx",
    "src/routes/$lang/settings/route.tsx",
  ];
  const stubs = `declare namespace JSX {
    interface Element { readonly jsx: unique symbol }
    interface ElementChildrenAttribute { children: {} }
    interface IntrinsicElements { main: { children: React.ReactNode } }
  }
  declare namespace React { type ReactNode = JSX.Element | string | null }
  declare module "react" { export function useMemo<T>(value: () => T, deps: readonly unknown[]): T }
  declare module "@tanstack/react-router" {
    export function Outlet(): JSX.Element;
    export function createFileRoute(path: string): (options: { component: () => JSX.Element }) => { useParams: () => object };
  }`;
  const app = {
    "app/settings/layout.tsx": layout("{}"),
    "app/[lang]/settings/layout.tsx": layout("{ lang: string }"),
  };
  const out = await migrate(app);
  const dir = written({ ...app, ...out, "stubs.d.ts": stubs });
  try {
    assert.equal(typecheck(dir, ...routes, "stubs.d.ts"), "");
    for (const route of routes) assert.match(out[route]!, /children: <Outlet \/>/);
    assert.doesNotMatch(out[routes[0]!]!, /Route\.useParams|\[params\]/);
    assert.match(out[routes[1]!]!, /Route\.useParams[\s\S]*\[params\]/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const ONE_PARAMETER = `module.exports = (phase) => {\n  return {\n    reactStrictMode: phase === "phase-development-server",\n    env: { PHASE: phase },\n  };\n};\n`;

test("a next.config function's app.config.ts passes strict tsc, one parameter or two", async () => {
  for (const config of [
    ONE_PARAMETER,
    `const { PHASE_PRODUCTION_BUILD } = require("next/constants");\nmodule.exports = (phase, { defaultConfig }) => ({ ...defaultConfig, env: { BUILD: String(phase === PHASE_PRODUCTION_BUILD) } });\n`,
    `export default function config(phase) {\n  return { basePath: phase === "phase-production-build" ? "" : "" };\n}\n`,
  ]) {
    const dir = written(await migrate({ [config.startsWith("export") ? "next.config.mjs" : "next.config.js"]: config }));
    try {
      assert.equal(typecheck(dir, "app.config.ts"), "", config);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("app.config.ts calls a next.config function with the phase Next.js would, and exports its config", async () => {
  const dir = written(await migrate({ "next.config.js": ONE_PARAMETER }));
  const argv = process.argv;
  const nodeEnv = process.env.NODE_ENV;
  try {
    // The built server: node .output/server/index.mjs with NODE_ENV=production.
    process.argv = [argv[0]!, join(dir, ".output/server/index.mjs")];
    process.env.NODE_ENV = "production";
    const config = (await import(pathToFileURL(join(dir, "app.config.ts")).href)).default;
    assert.deepEqual(config, { reactStrictMode: false, env: { PHASE: "phase-production-server" } });
  } finally {
    process.argv = argv;
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("currentPhase() is the build phase in vite build, the dev server's in vite dev, the production server's when built", async () => {
  const { currentPhase } = await import("../stand-ins/next/constants.ts");
  const argv = process.argv;
  const nodeEnv = process.env.NODE_ENV;
  const phaseOf = (args: string[], env?: string) => {
    process.argv = [argv[0]!, ...args];
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
    return currentPhase();
  };
  try {
    assert.equal(phaseOf(["/app/node_modules/vite/bin/vite.js", "build"], "production"), "phase-production-build");
    assert.equal(phaseOf(["/app/node_modules/.bin/vite", "build"]), "phase-production-build");
    assert.equal(phaseOf(["/app/node_modules/.bin/vite", "dev"]), "phase-development-server");
    assert.equal(phaseOf(["/app/node_modules/.bin/vite"]), "phase-development-server");
    assert.equal(phaseOf(["/app/.output/server/index.mjs"], "production"), "phase-production-server");
  } finally {
    process.argv = argv;
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  }
});

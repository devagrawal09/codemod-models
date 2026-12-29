// What the migration writes, checked by the tools that will read it: strict tsc and Node itself,
// not the text of the output.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
  // app.config's request types reach next/server, which uses Start's request API.
  if (files.includes("app.config.ts")) {
    const scope = join(dir, "node_modules/@tanstack");
    mkdirSync(scope, { recursive: true });
    symlinkSync(dirname(require.resolve("@tanstack/react-start/package.json")), join(scope, "react-start"), "junction");
  }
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
  // Use the same React JSX types for layout, Outlet and component. A second
  // branded global JSX.Element conflicts with the installed React declarations.
  const stubs = `/// <reference types="react" />
  declare module "@tanstack/react-router" {
    export function Outlet(): React.JSX.Element;
    // Every layout route starts its beforeLoad with noPageNotFound(matches) (src/start/no-page.ts).
    export function createFileRoute(path: string): (options: {
      beforeLoad?: (context: { matches: Array<{ staticData: {}; params: object }> }) => void;
      component: () => React.JSX.Element;
    }) => { useParams: () => object };
    export function notFound(options?: { routeId?: string }): Error;
    export const rootRouteId: "__root__";
    export function useLocation<T>(options: { select: (location: { pathname: string }) => T }): T;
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
    assert.match(out[routes[1]!]!, /Route\.useParams[\s\S]*\[params, path\]/);
    // Required props and the router's element result must still be checked.
    writeFileSync(join(dir, "bad-layout.tsx"), `import Layout from "./app/settings/layout";
import { createFileRoute } from "@tanstack/react-router";
export const missingChild = <Layout params={Promise.resolve({})} />;
export const invalidComponent = createFileRoute("/settings")({ component: () => "text" });`);
    const errors = typecheck(dir, "bad-layout.tsx", "stubs.d.ts");
    assert.match(errors, /bad-layout\.tsx\(3,\d+\): error TS2741: Property 'children' is missing/);
    assert.match(errors, /bad-layout\.tsx\(4,\d+\): error TS2322:/);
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

// Regression: `import …; export default (phase) => …` on one line kept its export (the rewrite
// was line-anchored), and app.config.ts had two default exports and no nextConfigFunction.
test("a config function exported on the line of an import is the one app.config.ts calls", async () => {
  const config = `import { PHASE_PRODUCTION_BUILD } from "next/constants"; export default (phase) => ({ env: { BUILD: String(phase === PHASE_PRODUCTION_BUILD) } });\n`;
  const dir = written(await migrate({ "next.config.mjs": config }));
  try {
    assert.equal(typecheck(dir, "app.config.ts"), "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * Loads the migrated app's vite.config.ts as Vite does, and calls its default export with Vite's
 * config env. Packages aren't installed here: each bare import is a stub exporting the names the
 * importing file asks for (defineConfig returns its argument, everything else is a no-op plugin).
 */
async function viteConfigOf(dir: string, env: { command: "build" | "serve"; isPreview?: boolean }) {
  return withStubs(dir, async () => {
    const mod = await import(pathToFileURL(join(dir, "vite.config.ts")).href);
    return typeof mod.default === "function" ? await mod.default({ mode: "production", ...env }) : mod.default;
  });
}

/**
 * Runs `fn` with the packages the files of `dir` import replaced by stubs: each exports the names
 * the importing file asks for (defineConfig and definePlugin return their argument; anything else
 * is a no-op that returns itself).
 */
async function withStubs<T>(dir: string, fn: () => Promise<T>): Promise<T> {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      // Node's direct TS runner, unlike Vite, needs a file extension.
      if (context.parentURL === pathToFileURL(join(dir, "src/start/instrumentation-entry.ts")).href &&
          specifier === "../../instrumentation") return next(specifier + ".ts", context);
      if (/^[@a-z]/i.test(specifier) && !specifier.startsWith("node:") && context.parentURL?.startsWith("file:") && context.parentURL.includes(dir)) {
        const parent = readFileSync(fileURLToPath(context.parentURL), "utf8");
        const escaped = specifier.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
        const names = [...parent.matchAll(new RegExp(`import\\s+(?:([\\w$]+)\\s*,?\\s*)?(?:\\{([^}]*)\\})?\\s*from\\s*["']${escaped}["']`, "g"))]
          .flatMap((m) => (m[2] ?? "").split(",").map((n) => n.trim()).filter((n) => n && !n.startsWith("type ")).map((n) => n.split(/\s+as\s+/)[0]!));
        return { url: `stub:${specifier}?${[...new Set(names)].join(",")}`, shortCircuit: true };
      }
      return next(specifier, context);
    },
    load(url, context, next) {
      if (!url.startsWith("stub:")) return next(url, context);
      const names = url.split("?")[1]!.split(",").filter(Boolean);
      const stub = "const stub = new Proxy(function () {}, { get: (_, key) => (key === 'then' ? undefined : stub), apply: () => stub });";
      const exports = names.map((n) => (n === "defineConfig" || n === "definePlugin" ? `export const ${n} = (c) => c;` : `export const ${n} = stub;`));
      return { format: "module", source: `${stub}\nexport default stub;\n${exports.join("\n")}\n`, shortCircuit: true };
    },
  });
  try {
    return await fn();
  } finally {
    hooks.deregister();
  }
}

/**
 * How Nitro 3.0.261103-rc starts plugins and holds requests on an async one, from its source
 * (nitro/dist/_build/common.mjs's generated plugin loop and runtime/internal/async-plugins.mjs),
 * so the generated plugin runs under the same rules: a plugin that returns a promise gates
 * h3.config.onRequest until it settles; a rejection fails held requests, and the bare
 * `ready.then()` leaves a promise whose rejection nobody handles.
 */
function startNitroPlugins(app: { h3: { config: { onRequest?: (event: unknown) => unknown } }; ready?: Promise<void>; captureError?: (e: unknown) => void }, plugins: ((app: never) => unknown)[]) {
  for (let i = 0; i < plugins.length; i++) {
    const result = plugins[i]!(app as never) as PromiseLike<unknown> | undefined;
    if (typeof result?.then === "function") {
      const h3 = app.h3;
      const onRequest = h3.config.onRequest;
      const gate = (event: unknown) => (app.ready ? app.ready.then(() => onRequest?.(event)) : onRequest?.(event));
      h3.config.onRequest = gate;
      const rest = plugins.slice(i + 1);
      const ready = (async () => {
        await result;
        for (const plugin of rest) await plugin(app as never);
      })().then(() => {
        if (h3.config.onRequest === gate) h3.config.onRequest = onRequest;
        app.ready = undefined;
      }, (error) => {
        app.captureError?.(error);
        throw error;
      });
      app.ready = ready;
      ready.then();
      return app;
    }
  }
  return app;
}

// The Sol review: when register() rejected, the built server answered 500 as next start does, but
// Nitro also logged [unhandledRejection], which next start doesn't (it catches its prepare() rejection).
test("a register() that rejects: held and later requests fail with the hook's error, logged once, and nothing is left unhandled", async () => {
  const source = { "instrumentation.ts": `export async function register() {\n  await new Promise((r) => setTimeout(r, 20));\n  throw new Error("db down");\n}\n` };
  const dir = written({ ...source, ...await migrate(source) });
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  const logged: unknown[] = [];
  const consoleError = console.error;
  console.error = (...args: unknown[]) => logged.push(args[0]);
  try {
    const plugin = await withStubs(dir, async () => (await import(pathToFileURL(join(dir, "src/start/instrumentation-entry.ts")).href)).default);
    const handled: string[] = [];
    const app = { hooks: { hook() {} }, h3: { config: { onRequest: (event: unknown) => { handled.push(String(event)); } } } };
    startNitroPlugins(app, [plugin]);
    // A request while register() runs is held, then fails with its error.
    const held = Promise.resolve(app.h3.config.onRequest("held")).then(() => "answered", (error: Error) => error.message);
    assert.equal(await held, "An error occurred while loading instrumentation hook: db down");
    await new Promise((r) => setTimeout(r, 10));
    // Afterwards too: every request fails; the server keeps running.
    assert.throws(() => app.h3.config.onRequest("later"), /An error occurred while loading instrumentation hook: db down/);
    assert.deepEqual(handled, [], "no request reached the app");
    assert.equal(logged.length, 1, "logged once");
    assert.deepEqual(unhandled, [], "no unhandled rejection");
  } finally {
    console.error = consoleError;
    process.off("unhandledRejection", onUnhandled);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a register() that resolves leaves requests to the app", async () => {
  const source = { "instrumentation.ts": `export async function register() {\n  globalThis.__registered = true;\n}\n` };
  const dir = written({ ...source, ...await migrate(source) });
  try {
    const plugin = await withStubs(dir, async () => (await import(pathToFileURL(join(dir, "src/start/instrumentation-entry.ts")).href)).default);
    const handled: string[] = [];
    const app: { hooks: { hook(): void }; h3: { config: { onRequest: (event: unknown) => unknown } }; ready?: Promise<void> } = { hooks: { hook() {} }, h3: { config: { onRequest: (event: unknown) => { handled.push(String(event)); } } } };
    startNitroPlugins(app, [plugin]);
    await app.h3.config.onRequest("held");
    await new Promise((r) => setTimeout(r, 0));
    await app.h3.config.onRequest("later");
    assert.deepEqual(handled, ["held", "later"]);
    assert.equal((globalThis as { __registered?: boolean }).__registered, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("named and star instrumentation re-exports run through the generated startup plugin", async () => {
  for (const statement of ['export { register, onRequestError } from "./hooks.ts";', 'export * from "./hooks.ts";']) {
    const sources = {
      "instrumentation.ts": statement,
      "hooks.ts": `export const register = () => { if (process.env.NEXT_RUNTIME === "nodejs") globalThis.__registered = true; };
export const onRequestError = () => { globalThis.__reported = true; };`,
    };
    const dir = written({ ...sources, ...await migrate(sources) });
    const seen = globalThis as { __registered?: boolean; __reported?: boolean };
    const prior = process.env.NEXT_RUNTIME;
    try {
      delete seen.__registered;
      delete seen.__reported;
      delete process.env.NEXT_RUNTIME;
      const plugin = await withStubs(dir, async () => (await import(pathToFileURL(join(dir, "src/start/instrumentation-entry.ts")).href)).default);
      let onError: ((error: Error, context: { event: undefined }) => void) | undefined;
      await plugin({ hooks: { hook(name: string, callback: typeof onError) {
        assert.equal(name, "error");
        onError = callback;
      } } });
      assert.equal(seen.__registered, true, statement);
      assert.ok(onError);
      onError(new Error("test"), { event: undefined });
      assert.equal(seen.__reported, true, statement);
    } finally {
      delete seen.__registered;
      delete seen.__reported;
      if (prior === undefined) delete process.env.NEXT_RUNTIME;
      else process.env.NEXT_RUNTIME = prior;
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

const PHASE_SEEN = `module.exports = (phase) => {\n  globalThis.__phaseSeen = phase;\n  return { poweredByHeader: false };\n};\n`;

test("vite.config calls a next.config function with the phase of Vite's command, not a guess from process.argv", async () => {
  const seen = globalThis as { __phaseSeen?: string };
  const argv = process.argv;
  for (const [env, phase] of [
    [{ command: "build" }, "phase-production-build"],
    [{ command: "serve" }, "phase-development-server"],
    [{ command: "serve", isPreview: true }, "phase-production-server"],
  ] as const) {
    // A fresh app per command: the config module and app.config.ts load once per process.
    const dir = written(await migrate({ "next.config.js": PHASE_SEEN }));
    delete seen.__phaseSeen;
    // As in a vite.build() API call: nothing on the command line says build.
    process.argv = [argv[0]!, join(dir, "build-script.mjs")];
    try {
      const config = await viteConfigOf(dir, env);
      assert.ok(config && typeof config === "object" && "plugins" in config, "the callback returns Vite's config");
      assert.equal(seen.__phaseSeen, phase, JSON.stringify(env));
    } finally {
      process.argv = argv;
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const { setPhase } = await import("../stand-ins/next/constants.ts");
  setPhase("");
});

test("currentPhase() is the phase vite.config recorded, else the production server in production", async () => {
  const { currentPhase, setPhase, phaseOfViteCommand } = await import("../stand-ins/next/constants.ts");
  const nodeEnv = process.env.NODE_ENV;
  try {
    setPhase("");
    process.env.NODE_ENV = "production";
    assert.equal(currentPhase(), "phase-production-server");
    delete process.env.NODE_ENV;
    assert.equal(currentPhase(), "phase-development-server");
    setPhase(phaseOfViteCommand("build"));
    assert.equal(currentPhase(), "phase-production-build");
  } finally {
    setPhase("");
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  }
});

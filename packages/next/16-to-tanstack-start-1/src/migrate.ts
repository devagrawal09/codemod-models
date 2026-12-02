// The migration's steps, run on one Next.js 16 app router app, as plain
// helpers: call them inside a workflow's step(() => ...). Each step is exported
// so a repo's own workflow can run extra steps before, between or after them;
// migrateFromNextToStart runs all of them in order, in one step.
import { parse } from "codemod/ast-grep";
import { createFile, deleteFile, replace } from "codemod/ast-edit";
import { files } from "codemod/files";
import { commitChanges } from "codemod/workflow";
import { next } from "@codemod-models/next-16";

import { emitRoute, relativeImport } from "./emit.ts";
import { readFacts, type SourceFacts } from "./facts.ts";
import { planRoutes, type NextRouteFile, type Plan } from "./plan.ts";
import { migrateRoot } from "./root.ts";
import { MODULE_MAP, migrateInstrumentation, migrateReactCache, migrateUseServer, migrateWorkerUrls, rewriteModules } from "./code.ts";
import { migrateNextConfig, migratePackageJson, migrateTsconfig, routerText, serverEntryText, viteConfigText } from "./config.ts";
import { supportFiles } from "./support/files.ts";

/** The app being migrated. Paths are relative to the workflow's target. */
export interface StartApp {
  /** The app's package directory: `.` or `apps/web`. */
  dir: string;
  manifest: string;
  configFile: string | null;
  /** True when the Next.js code lives under `src/`. */
  hasSrc: boolean;
}

export interface MigrateOptions {
  /** The app's directory under the target. Defaults to `--param app=...`, else the only Next.js 16 app in the target. */
  app?: string;
}

/** Start's source directory, under the app. TanStack Start reads routes from src/routes. */
const START_SRC = "src";
/** Where the Next.js stand-in modules go, relative to the app. */
export const SUPPORT_DIR = `${START_SRC}/start`;
const ROUTES_DIR = `${START_SRC}/routes`;
// An app read from inside a pnpm workspace (`-t apps/web`) declares `next: "catalog:"`,
// whose version is outside the target, so apps on an unreadable version count too.
const nextModel = () => next({ checkVersion: false });

const REMOVED_PACKAGES = ["next", "eslint-config-next", "@next/eslint-plugin-next", "@lingui/swc-plugin", "@lingui/loader"];


/** `path` (relative to the app) relative to the target. */
export function inApp(app: StartApp, path: string): string {
  return app.dir === "." || app.dir === "" ? path : `${app.dir}/${path}`;
}

/** A target-relative path inside the app, relative to the app. */
function fromApp(app: StartApp, path: string): string {
  return app.dir === "." || app.dir === "" ? path : path.slice(app.dir.length + 1);
}

/** The Next.js 16 app to migrate: `options.app` (a workflow's `--param app=...`), else the target's only app. */
export function findStartApp(options: MigrateOptions = {}): StartApp {
  const apps = nextModel().findApps().filter((a) => a.appDir && (Number.isNaN(a.major) || a.major === 16));
  const wanted = typeof options.app === "string" && options.app ? options.app : undefined;
  const found = wanted ? apps.find((a) => a.dir === wanted.replace(/^\.\/|\/$/g, "")) : apps.length === 1 ? apps[0] : undefined;
  if (!found) {
    const list = apps.map((a) => a.dir).join(", ") || "none";
    throw new Error(
      wanted
        ? `No Next.js 16 app router app at ${wanted} (found: ${list})`
        : `Pass --param app=<dir> to pick one Next.js 16 app router app (found: ${list})`,
    );
  }
  return { dir: found.dir, manifest: found.manifest, configFile: found.configFile, hasSrc: found.appDir === inApp({ dir: found.dir } as StartApp, "src/app") };
}

/** Maps each app router file to the TanStack Start route file it becomes. */
export function planStartRoutes(app: StartApp): Plan {
  const routes = nextModel()
    .findRoutes()
    .filter((route) => route.app === app.dir && route.router === "app")
    .map(({ node: _node, app: _app, ...route }: { node?: unknown; app: string } & NextRouteFile & { router: string }) => route);
  return planRoutes(routes as NextRouteFile[], inApp(app, ROUTES_DIR));
}

/** Writes src/routes/** and the Next.js stand-in modules under src/start/. */
export function writeStartRoutes(app: StartApp, plan: Plan) {
  function resolveRelative(from: string, specifier: string): string | null {
    const dir = from.split("/").slice(0, -1);
    for (const part of specifier.split("/")) {
      if (part === ".") continue;
      if (part === "..") dir.pop();
      else dir.push(part);
    }
    const base = dir.join("/");
    for (const ext of [".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts"]) {
      if (files.exists(base + ext)) return base + ext;
    }
    return null;
  }
  const factsCache = new Map<string, SourceFacts>();
  const facts = (file: string): SourceFacts => {
    let found = factsCache.get(file);
    if (!found) {
      found = readFacts(parse({ text: files.read(file), path: file }).root(), file);
      if (found.component.kind === "reexport" && found.component.reexportFrom?.startsWith(".")) {
        // `export { default } from "../projects/page"`: the props are the target's.
        const target = resolveRelative(file, found.component.reexportFrom);
        // Only the component is re-exported; metadata and the rest are this file's own.
        if (target) found = { ...found, client: facts(target).client, guards: facts(target).guards, component: { ...facts(target).component, kind: "reexport", reexportFrom: found.component.reexportFrom } };
      }
      factsCache.set(file, found);
    }
    return found;
  };
  const support = (from: string, module: string) => relativeImport(from, inApp(app, `${SUPPORT_DIR}/${module}.ts`));
  const slots = (layoutFile: string) => {
    const dir = layoutFile.split("/").slice(0, -1).join("/");
    return [...new Set(files.list(`${dir}/@*/**`).map((f) => f.slice(dir.length + 2).split("/")[0]))];
  };
  const changes = [];
  for (const route of plan.routes) {
    if (route.kind === "root") {
      const layout = parse({ text: files.read(route.source), path: route.source }).root();
      const root = migrateRoot(layout, route, facts(route.source), support);
      changes.push(...root.edits, createFile(route.routeFile, root.routeText));
      continue;
    }
    changes.push(createFile(route.routeFile, emitRoute(route, { facts, support, slots })));
  }
  for (const [path, text] of Object.entries(supportFiles)) changes.push(createFile(inApp(app, `${SUPPORT_DIR}/${path}`), text));
  commitChanges(changes);
  return { routes: plan.routes.length, skipped: plan.skipped };
}

/**
 * Rewrites the app's own modules: next/* imports, "use server" modules,
 * React cache(), worker URLs, instrumentation.ts. Returns the instrumentation
 * file it rewrote, relative to the app.
 */
export function rewriteAppCode(app: StartApp, plan: Plan): string | undefined {
  const routeModules = new Set(plan.routes.flatMap((route) => [route.source, route.pending, route.error, route.notFound].filter((f): f is string => Boolean(f))));
  const include = app.hasSrc ? ["src/**/*.ts", "src/**/*.tsx", "*.ts", "*.tsx"] : ["**/*.ts", "**/*.tsx"];
  const supportDir = inApp(app, SUPPORT_DIR);
  const skip = [`${supportDir}/`, `${inApp(app, ROUTES_DIR)}/`];
  const paths = [...new Set(include.flatMap((p) => files.list(inApp(app, p))))].filter(
    (path) => !skip.some((dir) => path.startsWith(dir)) && !/(^|\/)(node_modules|\.next)\//.test(path) && !/^next\.config\./.test(fromApp(app, path)),
  );
  let instrumentation: string | undefined;
  for (const path of paths) {
    const root = parse({ text: files.read(path), path, language: "tsx" }).root();
    const isInstrumentation = /^(src\/)?instrumentation\.(ts|js)$/.test(fromApp(app, path));
    const edits = [
      ...rewriteModules(root, path, supportDir),
      ...migrateUseServer(root, path, supportDir, routeModules.has(path)),
      ...migrateReactCache(root, path, supportDir),
      ...migrateWorkerUrls(root),
      ...(isInstrumentation ? migrateInstrumentation(root) : []),
    ];
    if (!edits.length) continue;
    commitChanges(edits);
    if (isInstrumentation) instrumentation = fromApp(app, path);
  }
  return instrumentation;
}

/**
 * next.config to vite.config.ts + app.config.ts, the server and router
 * entries, package.json and tsconfig.json. `instrumentation` is relative to the app.
 */
export function rewriteAppConfig(app: StartApp, instrumentation?: string) {
  // Replaces a JSON file's whole content (tsconfig.json may hold comments, which the rewrite drops).
  const rewriteJson = (path: string, text: string) => {
    const root = parse({ text: files.read(path), path }).root();
    return replace(root.children().find((c) => c.isNamed()) ?? root, text);
  };
  const at = (path: string) => inApp(app, path);
  const aliases: Record<string, string> = {};
  for (const [specifier, target] of Object.entries(MODULE_MAP)) {
    if ("support" in target) aliases[specifier] = `${SUPPORT_DIR}/${Object.keys(supportFiles).find((p) => p.replace(/\.tsx?$/, "") === target.support)}`;
  }
  const packageAliases = Object.fromEntries(Object.entries(MODULE_MAP).flatMap(([specifier, target]) => ("module" in target ? [[specifier, target.module]] : [])));
  const changes = [];
  let facts = { lingui: false, reactCompiler: false, workflow: false, dropped: [] as { key: string; why: string }[], unknown: [] as string[] };
  let buildStatements: string[] = [];
  let buildImports: string[] = [];
  if (app.configFile) {
    const config = nextModel().configOf(app.configFile);
    if (!config) throw new Error(`${app.configFile}: the Next.js model found no config in it`);
    const migrated = migrateNextConfig(config.node.getRoot().root(), config.node, config.wrappers, `./${SUPPORT_DIR}/next/request`);
    facts = migrated.facts;
    buildStatements = migrated.buildStatements;
    buildImports = migrated.buildImports;
    changes.push(deleteFile(app.configFile), createFile(at("app.config.ts"), migrated.appConfig));
  } else {
    changes.push(createFile(at("app.config.ts"), `import type { NextConfig } from "./${SUPPORT_DIR}/next/request";\n\nexport default {} satisfies NextConfig;\n`));
  }
  const pkg = JSON.parse(files.read(app.manifest));
  facts = { ...facts, lingui: Boolean(pkg.dependencies?.["@lingui/core"] && files.exists(at("lingui.config.js"))) || facts.lingui };
  // tsconfig.json may hold comments and trailing commas.
  const tsconfig = at("tsconfig.json");
  const tsconfigText = files.exists(tsconfig) ? files.read(tsconfig) : "{}";
  const tsconfigPaths: Record<string, string[]> = JSON.parse(tsconfigText.replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1")).compilerOptions?.paths ?? {};
  const proxyFile = ["src/proxy.ts", "proxy.ts", "src/middleware.ts", "middleware.ts"].find((f) => files.exists(at(f)));
  // src/server.ts imports the proxy relative to src/.
  const proxyImport = proxyFile ? (proxyFile.startsWith("src/") ? `./${proxyFile.slice(4)}` : `../${proxyFile}`).replace(/\.ts$/, "") : "./proxy";
  changes.push(
    createFile(at("vite.config.ts"), viteConfigText({ facts, buildStatements, buildImports, aliases, packageAliases, tsconfigPaths, nitroPlugins: instrumentation ? [instrumentation] : [] })),
    createFile(at(`${START_SRC}/server.ts`), serverEntryText(Boolean(proxyFile)).replace('"./proxy"', JSON.stringify(proxyImport))),
    createFile(at(`${START_SRC}/router.tsx`), routerText),
    rewriteJson(app.manifest, JSON.stringify(migratePackageJson(pkg, facts, REMOVED_PACKAGES), null, 2)),
  );
  if (files.exists(tsconfig)) changes.push(rewriteJson(tsconfig, JSON.stringify(migrateTsconfig(JSON.parse(tsconfigText.replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1")), aliases), null, 2)));
  if (files.exists(at("next-env.d.ts"))) changes.push(deleteFile(at("next-env.d.ts")));
  commitChanges(changes);
  return { dropped: facts.dropped, unknown: facts.unknown };
}

/**
 * Moves one Next.js 16 app router app to TanStack Start (Router + Query), in
 * one step: `await step("Next.js to TanStack Start", () => migrateFromNextToStart(params))`.
 * The app is `options.app`, else the target's only Next.js 16 app.
 */
export function migrateFromNextToStart(options: MigrateOptions = {}) {
  const app = findStartApp(options);
  const plan = planStartRoutes(app);
  const routes = writeStartRoutes(app, plan);
  const instrumentation = rewriteAppCode(app, plan);
  return { app: app.dir, ...routes, ...rewriteAppConfig(app, instrumentation) };
}

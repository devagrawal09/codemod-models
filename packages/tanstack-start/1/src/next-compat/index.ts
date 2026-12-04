import { parse } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { dependencies } from "codemod/deps";
import { createFile, deleteFile, files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { ROUTES_DIR, relativeImport, type Plan, type PlannedRoute } from "@codemod-models/tanstack-router-1";

import { MODULE_MAP, migrateInstrumentation, migrateReactCache, migrateUseServer, migrateWorkerUrls, rewriteModules } from "./code.ts";
import {
  VERSIONS,
  type ConfigFacts,
  migrateNextConfig,
  migratePackageJson,
  migrateScripts,
  migrateTsconfig,
  migrateVitestConfig,
  nextAliasLines,
  routerText,
  serverEntryText,
  viteConfigText,
} from "./config.ts";
import { emitRoute } from "./emit.ts";
import { GEIST_FONTS_PREFIX, fontsCss, geistFontsAlias, googleFontsHref, googleFontsModule } from "./fonts.ts";
import { migrateRoot } from "./root.ts";
import { ROUTER_CONTEXT_IMPORT, TEST_ROUTER_FILE, migrateRouterTest, testRouterText } from "./router-tests.ts";
import { standInFiles } from "./stand-ins.ts";
import type { Flag, FontCall, FontScan, FromStep, NextApp, NextReader } from "./types.ts";

export type { ConfigFacts } from "./config.ts";
export type { Flag, FontCall, FontScan, NextApp, NextReader, RouteModuleFacts } from "./types.ts";

/** Start's source directory, and where the stand-ins for next/* modules go, both under the app. */
const START_SRC = "src";
export const STAND_INS_DIR = `${START_SRC}/start`;

const inApp = (app: Pick<NextApp, "dir">, path: string) => (app.dir === "." || app.dir === "" ? path : `${app.dir}/${path}`);
const fromApp = (app: Pick<NextApp, "dir">, path: string) => (app.dir === "." || app.dir === "" ? path : path.slice(app.dir.length + 1));

/** What a writer hands back: the changes for `commitChanges()`, and the files they create or edit. */
export interface Written {
  changes: CommitChange[];
  written: string[];
}

/** `to` (relative to the target, extension kept) as seen from the file `from`. */
function relativePath(from: string, to: string): string {
  const fromDir = from.split("/").slice(0, -1);
  const parts = to.split("/");
  let i = 0;
  while (i < fromDir.length && i < parts.length - 1 && fromDir[i] === parts[i]) i++;
  return `${"../".repeat(fromDir.length - i) || "./"}${parts.slice(i).join("/")}`;
}

/** JSON with comments and trailing commas, as tsconfig.json allows. */
function parseJsonc(text: string): any {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      const end = /"(?:[^"\\]|\\.)*"/y;
      end.lastIndex = i;
      const string = end.exec(text)?.[0] ?? c;
      out += string;
      i += string.length - 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2);
      if (i < 0) break;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

/** The directories the writers fill, relative to the target: the app's own code is everything outside them. */
export function writtenDirs(app: Pick<NextApp, "dir">): string[] {
  return [inApp(app, STAND_INS_DIR), inApp(app, ROUTES_DIR)];
}

const METADATA_BODIES = {
  robots: { file: "robots[.]txt.ts", body: (value: string) => `robotsToText(${value})` },
  sitemap: { file: "sitemap[.]xml.ts", body: (value: string) => `sitemapToXml(${value})` },
  manifest: { file: "manifest[.]webmanifest.ts", body: (value: string) => `JSON.stringify(${value})` },
} as const;

/**
 * robots.ts, sitemap.ts and manifest.ts as server routes that serialize what their default export
 * returns. One that makes a sitemap per id, or whose URL another route already serves, is skipped.
 */
function metadataRouteFiles(reader: NextReader, app: NextApp, plan: Plan): { changes: CommitChange[]; written: string[]; skipped: { file: string; why: string }[] } {
  const taken = new Set(plan.routes.map((route) => route.id.replace(/\/\([^/]*\)/g, "").replace(/\/$/, "")));
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const skipped: { file: string; why: string }[] = [];
  for (const route of reader.metadataFiles(app)) {
    const source = route.file;
    if (taken.has(route.path)) {
      skipped.push({ file: source, why: `${route.path} is already a route` });
      continue;
    }
    if (route.perId) {
      skipped.push({ file: source, why: "generateSitemaps: one sitemap per id" });
      continue;
    }
    const routeFile = inApp(app, `${ROUTES_DIR}/${METADATA_BODIES[route.name].file}`);
    const awaited = route.async;
    const serialize = route.name === "manifest" ? [] : [`import { ${route.name === "robots" ? "robotsToText" : "sitemapToXml"} } from ${JSON.stringify(relativeImport(routeFile, inApp(app, `${STAND_INS_DIR}/metadata.ts`)))};`];
    written.push(routeFile);
    changes.push(
      createFile(
        routeFile,
        `// Next.js served ${source.slice(app.appDir.length + 1)} as ${route.path}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "@tanstack/react-router";
import ${route.name} from ${JSON.stringify(relativeImport(routeFile, source))};
${serialize.join("\n")}${serialize.length ? "\n" : ""}
export const Route = createFileRoute(${JSON.stringify(route.path)})({
  server: {
    handlers: {
      GET: ${awaited ? "async " : ""}() => new Response(${METADATA_BODIES[route.name].body(`${awaited ? "await " : ""}${route.name}()`)}, { headers: { "Content-Type": ${JSON.stringify(route.contentType)} } }),
    },
  },
});
`,
      ),
    );
  }
  return { changes, written, skipped };
}

/**
 * opengraph-image, twitter-image, icon and apple-icon modules as server routes at the URL Next.js
 * served them from. `heads` gives the route at the same folder the `metadataToHead()` argument
 * that adds their head tags, by route file.
 */
function imageRouteFiles(reader: NextReader, app: NextApp, plan: Plan): { changes: CommitChange[]; written: string[]; skipped: { file: string; why: string }[]; heads: Map<string, string> } {
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const skipped: { file: string; why: string }[] = [];
  const byDir = new Map<string, Record<string, string>>();
  for (const { file: source, dirs, name, key, perId } of reader.imageFiles(app)) {
    if (perId) {
      skipped.push({ file: source, why: `${name}: Next.js served one image per id or path; write its route by hand` });
      continue;
    }
    const segments = dirs.filter((d) => !/^\(.*\)$/.test(d)).map((d) => d.replace(/^\[(.+)\]$/, "$$$1"));
    const id = `/${[...segments, name].join("/")}`;
    const routeFile = inApp(app, `${ROUTES_DIR}/${[...segments, `${name}.ts`].join("/")}`);
    const params = segments.filter((s) => s.startsWith("$"));
    written.push(routeFile);
    changes.push(
      createFile(
        routeFile,
        `// Next.js served ${source.slice(app.appDir.length + 1)} as ${id}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "@tanstack/react-router";
import Image from ${JSON.stringify(relativeImport(routeFile, source))};
import { syncable } from ${JSON.stringify(relativeImport(routeFile, inApp(app, `${STAND_INS_DIR}/next/syncable.ts`)))};

// Image functions written for Next.js 14 take params as a plain object, later ones as a promise.
const render = Image as unknown as (props: { params: unknown }) => Response | Promise<Response>;

export const Route = createFileRoute(${JSON.stringify(id)})({
  server: {
    handlers: {
      GET: async (${params.length ? "{ params }" : ""}) => render({ params: syncable(${params.length ? "params" : "{}"}) }),
    },
  },
});
`,
      ),
    );
    const url = `/${[...segments.map((s) => (s.startsWith("$") ? `\${data.params.${s.slice(1)}}` : s)), name].join("/")}`;
    byDir.set(dirs.join("/"), { ...byDir.get(dirs.join("/")), [key]: params.length ? `\`${url}\`` : JSON.stringify(url) });
  }
  const heads = new Map<string, string>();
  for (const [dir, images] of byDir) {
    const at = plan.routes.filter((r) => r.kind !== "handler" && r.source.slice(app.appDir.length + 1).split("/").slice(0, -1).join("/") === dir);
    const route = at.find((r) => r.kind === "layout") ?? at.find((r) => r.kind === "root") ?? at.find((r) => r.kind === "page");
    if (route) heads.set(route.routeFile, `{ ${Object.entries(images).map(([k, v]) => `${k}: ${v}`).join(", ")} }`);
  }
  return { changes, written, skipped, heads };
}

/**
 * One flag per parallel route slot folder (`@modal`) the plan left out: Start has no slots, so
 * what the slot rendered needs a page or layout of its own.
 */
function slotFlags(plan: Plan): Flag[] {
  const folders = new Map<string, string[]>();
  for (const { file } of plan.skipped) {
    const folder = file.match(/^(.*?\/@[^/]+)\//)?.[1];
    if (folder) folders.set(folder, [...(folders.get(folder) ?? []), file]);
  }
  return [...folders].map(([folder, inside]) => ({
    file: inside.find((f) => /\/page\.[jt]sx?$/.test(f)) ?? inside[0]!,
    why: `parallel route slot ${folder.split("/").at(-1)} isn't migrated (${inside.length} file${inside.length === 1 ? "" : "s"}); Start has no slots, so render it from a page or layout`,
  }));
}

const fontsCssFileOf = (app: NextApp) => inApp(app, `${STAND_INS_DIR}/next/fonts.css`);

/**
 * The planned route files: each page, layout and route handler rendered or called from a file
 * route, the root layout as the root route, and the metadata and image files as server routes.
 * The root layout itself loses its `<html>` and `<body>`, which move to the root route.
 */
export function fileRoutes(reader: NextReader, app: NextApp, planned: FromStep<Plan>, fontScan: FromStep<Pick<FontScan, "calls">>): Written & { routes: number; skipped: { file: string; why: string }[]; flagged: Flag[] } {
  const plan = planned as Plan;
  const fonts = fontScan as { calls: FontCall[] };
  const facts = reader.routeModules();
  const standIn = (from: string, module: string) => relativeImport(from, inApp(app, `${STAND_INS_DIR}/${module}.ts`));
  const images = imageRouteFiles(reader, app, plan);
  const changes: CommitChange[] = [];
  const written: string[] = [];
  for (const route of plan.routes) {
    written.push(route.routeFile);
    if (route.kind === "root") {
      const layout = parse({ text: files.read(route.source), path: route.source }).root();
      const rootFonts = fonts.calls.length ? { css: relativePath(route.routeFile, fontsCssFileOf(app)), google: googleFontsHref(fonts.calls) } : undefined;
      const root = migrateRoot(layout, route, facts(route.source), standIn, rootFonts, images.heads.get(route.routeFile));
      if (root.edits.length) written.push(route.source);
      changes.push(...root.edits, createFile(route.routeFile, root.routeText));
      continue;
    }
    changes.push(createFile(route.routeFile, emitRoute(route, { facts, support: standIn, slots: reader.parallelSlots, fileImages: images.heads.get(route.routeFile) })));
  }
  const metadata = metadataRouteFiles(reader, app, plan);
  changes.push(...metadata.changes, ...images.changes);
  written.push(...metadata.written, ...images.written);
  return {
    changes,
    written,
    routes: plan.routes.length + metadata.changes.length + images.changes.length,
    skipped: [...plan.skipped, ...metadata.skipped, ...images.skipped],
    flagged: slotFlags(plan),
  };
}

/** The relative imports of a stand-in, as stand-in paths: what it needs beside itself. */
function standInsNeededBy(path: string, text: string, all: readonly string[]): string[] {
  const dir = path.split("/").slice(0, -1);
  const needed: string[] = [];
  for (const [, specifier] of text.matchAll(/from\s+["'](\.[^"']*)["']/g)) {
    const parts = [...dir];
    for (const part of specifier!.split("/")) {
      if (part === ".") continue;
      if (part === "..") parts.pop();
      else parts.push(part);
    }
    const base = parts.join("/");
    const found = all.find((candidate) => candidate.replace(/\.(d\.ts|tsx?|css)$/, "") === base || candidate === base);
    if (found) needed.push(found);
  }
  return needed;
}

export interface StandInOptions {
  /**
   * The stand-ins to write, by path under the stand-ins directory without extension (`next/link`,
   * `metadata`), each with the stand-ins it imports. Default: all of them. A codemod that rewrote
   * every use of an API natively leaves its stand-in out.
   */
  only?: readonly string[];
}

/**
 * The stand-in modules under `src/start/` that keep next/* imports, metadata, server actions and
 * the request pipeline working on Start, with one loader per Google font the app imports and
 * fonts.css for the classes its font calls hand back.
 */
export function standIns(app: NextApp, fontScan: FromStep<Pick<FontScan, "calls" | "googleExports">>, options: StandInOptions = {}): Written {
  const fonts = fontScan as Pick<FontScan, "calls" | "googleExports">;
  const all: Record<string, string> = { ...standInFiles, "next/font-google.ts": googleFontsModule(fonts.googleExports) };
  const paths = Object.keys(all);
  let wanted = paths;
  if (options.only) {
    const names = new Set(options.only);
    const queue = paths.filter((path) => names.has(path.replace(/\.(d\.ts|tsx?)$/, "")));
    const kept = new Set<string>();
    while (queue.length) {
      const path = queue.pop()!;
      if (kept.has(path)) continue;
      kept.add(path);
      queue.push(...standInsNeededBy(path, all[path]!, paths));
    }
    wanted = paths.filter((path) => kept.has(path));
  }
  const changes: CommitChange[] = [];
  const written: string[] = [];
  for (const path of wanted) {
    written.push(inApp(app, `${STAND_INS_DIR}/${path}`));
    changes.push(createFile(inApp(app, `${STAND_INS_DIR}/${path}`), all[path]!));
  }
  if (fonts.calls.length) {
    written.push(fontsCssFileOf(app));
    changes.push(createFile(fontsCssFileOf(app), fontsCss(fonts.calls, fontsCssFileOf(app))));
  }
  return { changes, written };
}

/** What `appCode` found in the modules it rewrote, relative to the app. */
export interface AppCode {
  readonly instrumentation: string | null;
  /** Modules whose server actions became server functions. */
  readonly actionModules: readonly string[];
}

/**
 * The app's own modules, rewritten: next/* imports point at the stand-ins, a `"use server"`
 * module's exports become server functions that keep their call signature, React's `cache`
 * becomes the per-request cache, bare-specifier worker URLs become Vite worker imports, and
 * instrumentation.ts becomes a Nitro plugin.
 */
export function appCode(reader: NextReader, app: NextApp, sources: readonly string[], plan: { readonly routes: readonly Pick<PlannedRoute, "source" | "pending" | "error" | "notFound">[] }): Written & AppCode {
  const routeModules = new Set(plan.routes.flatMap((route) => [route.source, route.pending, route.error, route.notFound].filter((f): f is string => Boolean(f))));
  const standInsDir = inApp(app, STAND_INS_DIR);
  let instrumentation: string | undefined;
  const actionModules: string[] = [];
  const changes: CommitChange[] = [];
  const written: string[] = [];
  for (const path of sources) {
    const root = parse({ text: files.read(path), path, language: "tsx" }).root();
    const isInstrumentation = reader.isInstrumentationFile(app, path);
    const isRouteModule = routeModules.has(path);
    const directive = reader.directiveOf(root);
    const actions = directive?.value === "use server" ? reader.serverActionExports(root) : [];
    if (directive?.value === "use server" && !isRouteModule && actions.length > 0) actionModules.push(fromApp(app, path));
    const edits = [
      ...rewriteModules(root, path, standInsDir),
      ...migrateUseServer(root, path, standInsDir, { directive, actions, isRouteModule }),
      ...migrateReactCache(root, path, standInsDir, directive?.value ?? null),
      ...migrateWorkerUrls(root),
      ...(isInstrumentation ? migrateInstrumentation(root) : []),
    ];
    if (!edits.length) continue;
    changes.push(...edits);
    written.push(path);
    if (isInstrumentation) instrumentation = fromApp(app, path);
  }
  return { changes, written, instrumentation: instrumentation ?? null, actionModules };
}

/**
 * Component tests that mount Next.js's private router contexts, rendered under a TanStack Router
 * at the same URL instead. Ones the model can't follow are flagged and left as they are.
 */
export function routerTests(app: NextApp, sources: readonly string[]): Written & { routerTests: string[]; flagged: Flag[] } {
  const helper = inApp(app, `${STAND_INS_DIR}/${TEST_ROUTER_FILE}`);
  const changes: CommitChange[] = [];
  const tests: string[] = [];
  const flagged: Flag[] = [];
  for (const path of sources) {
    const text = files.read(path);
    if (!ROUTER_CONTEXT_IMPORT.test(text)) continue;
    const migrated = migrateRouterTest(path, text, relativeImport(path, helper));
    if (!migrated) continue;
    flagged.push(...migrated.flagged);
    if (migrated.text === undefined) continue;
    changes.push(replace(parse({ text, path, language: "tsx" }).root(), migrated.text));
    tests.push(path);
  }
  if (tests.length) changes.push(createFile(helper, testRouterText));
  return { changes, written: tests.length ? [...tests, helper] : [], routerTests: tests, flagged };
}

/** What `buildSetup` read from next.config and the app, for the writers after it. */
export interface BuildSetup {
  facts: ConfigFacts;
  dropped: { key: string; why: string }[];
  unknown: string[];
  inlinedFiles: string[];
  flagged: Flag[];
}

function standInAliases(): Record<string, string> {
  const aliases: Record<string, string> = {};
  for (const [specifier, target] of Object.entries(MODULE_MAP)) {
    if ("support" in target) aliases[specifier] = `${STAND_INS_DIR}/${Object.keys(standInFiles).find((p) => p.replace(/\.tsx?$/, "") === target.support)}`;
  }
  return aliases;
}

/**
 * next.config as app.config.ts (what still runs per request) and vite.config.ts (the build), with
 * Start's server and router entries. `code` is what `appCode` returned.
 */
export function buildSetup(reader: NextReader, app: NextApp, code: AppCode = { instrumentation: null, actionModules: [] }): Written & BuildSetup {
  const { instrumentation } = code;
  const at = (path: string) => inApp(app, path);
  const aliases = standInAliases();
  const packageAliases = Object.fromEntries(Object.entries(MODULE_MAP).flatMap(([specifier, target]) => ("module" in target ? [[specifier, target.module]] : [])));
  const changes: CommitChange[] = [];
  const written: string[] = [];
  let facts: ConfigFacts = { lingui: false, reactCompiler: false, workflow: false, dropped: [], unknown: [] };
  let buildStatements: string[] = [];
  let buildImports: string[] = [];
  const config = reader.nextConfig(app);
  if (config && app.configFile) {
    const migrated = migrateNextConfig(config.node.getRoot().root(), config.node, config.wrappers, `./${STAND_INS_DIR}/next/request`);
    facts = migrated.facts;
    buildStatements = migrated.buildStatements;
    buildImports = migrated.buildImports;
    changes.push(deleteFile(app.configFile), createFile(at("app.config.ts"), migrated.appConfig));
  } else {
    changes.push(createFile(at("app.config.ts"), `import type { NextConfig } from "./${STAND_INS_DIR}/next/request";\n\nexport default {} satisfies NextConfig;\n`));
  }
  written.push(at("app.config.ts"));
  const pkg = JSON.parse(files.read(app.manifest));
  const viteConfig = at(pkg.type === "module" ? "vite.config.ts" : "vite.config.mts");
  facts = { ...facts, lingui: Boolean(pkg.dependencies?.["@lingui/core"] && files.exists(at("lingui.config.js"))) || facts.lingui, tailwind: reader.postcssTailwind(app) };
  const tsconfig = at("tsconfig.json");
  const tsconfigPaths: Record<string, string[]> = parseJsonc(files.exists(tsconfig) ? files.read(tsconfig) : "{}").compilerOptions?.paths ?? {};
  const assets = reader.tracedAssetReads(app);
  const fromConfig = (path: string) => relativePath(viteConfig, path);
  const geistFonts = files.exists(fontsCssFileOf(app)) && files.read(fontsCssFileOf(app)).includes(GEIST_FONTS_PREFIX);
  const proxyFile = reader.proxyFile(app);
  const proxyImport = proxyFile ? (proxyFile.startsWith("src/") ? `./${proxyFile.slice(4)}` : `../${proxyFile}`).replace(/\.ts$/, "") : "./proxy";
  changes.push(
    createFile(
      viteConfig,
      viteConfigText({
        facts,
        buildStatements,
        buildImports,
        aliases,
        packageAliases,
        tsconfigPaths,
        nitroPlugins: [`${STAND_INS_DIR}/runtime-env.ts`, ...(instrumentation ? [instrumentation] : [])],
        inlinedReads: assets.inlined.map((read) => ({ ...read, module: fromConfig(read.module), file: fromConfig(read.file) })),
        extraAliases: geistFonts ? [geistFontsAlias] : [],
        serverExternals: reader.serverExternalPackages(),
      }),
    ),
    createFile(
      at(`${START_SRC}/server.ts`),
      serverEntryText(Boolean(proxyFile), code.actionModules.map((m) => relativePath(`${START_SRC}/server.ts`, m).replace(/\.[jt]sx?$/, ""))).replace('"./proxy"', JSON.stringify(proxyImport)),
    ),
    createFile(at(`${START_SRC}/router.tsx`), routerText),
  );
  written.push(viteConfig, at(`${START_SRC}/server.ts`), at(`${START_SRC}/router.tsx`));
  if (files.exists(at("next-env.d.ts"))) changes.push(deleteFile(at("next-env.d.ts")));
  return { changes, written, facts, dropped: facts.dropped, unknown: facts.unknown, inlinedFiles: assets.inlined.map((r) => `${r.module}: ${r.file}`), flagged: [...assets.flagged] };
}

/**
 * tsconfig.json without Next.js's plugin and generated types, with the stand-ins as `paths`; and
 * an existing vitest config with the same next/* aliases as vite.config.ts, running the packages
 * that import next/* themselves (`nextPeers`, from the lockfile) through Vite so the aliases
 * reach them.
 */
export function typeAndTestSetup(reader: NextReader, app: NextApp, nextPeers?: readonly string[]): Written & { flagged: Flag[] } {
  const at = (path: string) => inApp(app, path);
  const aliases = standInAliases();
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const flagged: Flag[] = [];
  const tsconfig = at("tsconfig.json");
  if (files.exists(tsconfig)) {
    const text = files.read(tsconfig);
    const root = parse({ text, path: tsconfig }).root();
    changes.push(replace(root.children().find((c) => c.isNamed()) ?? root, JSON.stringify(migrateTsconfig(parseJsonc(text), aliases), null, 2)));
    written.push(tsconfig);
  }
  const vitestConfig = ["vitest.config.ts", "vitest.config.mts", "vitest.config.js", "vitest.config.mjs"].map(at).find((f) => files.exists(f));
  if (vitestConfig) {
    const text = files.read(vitestConfig);
    const migrated = migrateVitestConfig(text, nextAliasLines(aliases), reader.packagesImportingNext(app, nextPeers));
    if (migrated === null) flagged.push({ file: vitestConfig, why: "tests still resolve next/* to Next.js; add vite.config.ts's next/* aliases to this config" });
    else {
      changes.push(replace(parse({ text, path: vitestConfig }).root(), migrated));
      written.push(vitestConfig);
    }
  }
  return { changes, written, flagged };
}

/** package.json scripts that ran the Next.js CLI, running Vite and Nitro's server instead. */
export function packageScripts(app: NextApp): Written {
  const text = files.read(app.manifest);
  const scripts: Record<string, unknown> = JSON.parse(text).scripts ?? {};
  const migrated = migrateScripts(scripts);
  const root = parse({ text, path: app.manifest }).root();
  const changes: CommitChange[] = [];
  const object = root.find({ rule: { kind: "pair", has: { field: "key", regex: '^"scripts"$' }, inside: { kind: "object", inside: { kind: "document" } } } })?.field("value");
  for (const pair of object?.children().filter((c) => c.kind() === "pair") ?? []) {
    const name: unknown = JSON.parse(pair.field("key")!.text());
    const value = pair.field("value");
    if (typeof name !== "string" || value?.kind() !== "string" || migrated[name] === undefined || migrated[name] === scripts[name]) continue;
    changes.push(replace(value, JSON.stringify(migrated[name])));
  }
  return { changes, written: changes.length ? [app.manifest] : [] };
}

const SAME_MAJOR = new Set(["@babel/core", "babel-plugin-react-compiler", "@tanstack/react-query"]);

const versionParts = (v: string) => v.split(/[.-]/).slice(0, 3).map(Number);
function atLeast(version: string, floor: string): boolean {
  const [a, b] = [versionParts(version), versionParts(floor)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return true;
}

/** A catalog entry to raise to the version Start needs, and the packages that take the entry. */
export interface CatalogRaise {
  file: string;
  catalog: string;
  name: string;
  range: string;
  /** Directories of the repository's packages that declare `name` through this catalog entry. */
  packages: string[];
}

/**
 * What other packages in the target declare for the dependencies Start needs, so the app shares
 * their copy: a second copy of Vite breaks the plugins' types. A range new enough is reused as
 * written ("catalog:test", "^5.90.0"); a catalog entry on the same major but too old is raised,
 * and the app takes the catalog ref.
 */
function workspaceVersions(app: NextApp): { versions: Record<string, string>; raise: CatalogRaise[] } {
  const wanted = Object.assign({}, ...Object.values(VERSIONS)) as Record<string, string>;
  const versions: Record<string, string> = {};
  const raise: CatalogRaise[] = [];
  const deps = dependencies();
  for (const pkg of deps.packages({ all: true })) {
    if (pkg.dir === app.dir) continue;
    for (const [name, version] of Object.entries(wanted)) {
      if (versions[name]) continue;
      const declaration = pkg.declaration(name);
      const min = declaration?.minVersion();
      if (!declaration || !min) continue;
      const sameMajor = versionParts(min)[0] === versionParts(version)[0];
      if (atLeast(min, version) || (sameMajor && SAME_MAJOR.has(name))) {
        versions[name] = declaration.range;
      } else if (sameMajor && declaration.catalog) {
        const { file, name: catalog } = declaration.catalog;
        versions[name] = declaration.range;
        raise.push({
          file,
          catalog,
          name,
          range: `^${version}`,
          packages: deps.declarations(name).flatMap((d) => (d.catalog?.file === file && d.catalog.name === catalog ? [d.package.dir] : [])),
        });
      }
    }
  }
  return { versions, raise };
}

export type DependencySection = "prod" | "dev";

/**
 * The app's dependencies on Start, as edits for `dependencies()` from `codemod/deps`: the
 * framework's own packages to remove, Start's to declare (reusing a range or catalog ref another
 * package of the repository already has), and catalog entries to raise.
 */
export interface DependencySwap {
  remove: { name: string; kind: DependencySection }[];
  add: { name: string; range: string; kind: DependencySection }[];
  raise: CatalogRaise[];
}

/** `replaced` names the packages that go: the Next.js model's `ownPackages()`. `setup` is what `buildSetup` returned. */
export function dependencySwap(app: NextApp, setup: FromStep<Pick<BuildSetup, "facts">>, replaced: readonly string[]): DependencySwap {
  const pkg = JSON.parse(files.read(app.manifest));
  const workspace = workspaceVersions(app);
  const migrated = migratePackageJson(pkg, setup.facts as ConfigFacts, [...replaced], workspace.versions);
  const swap: DependencySwap = { remove: [], add: [], raise: workspace.raise };
  for (const [section, kind] of [["dependencies", "prod"], ["devDependencies", "dev"]] as const) {
    const before: Record<string, string> = pkg[section] ?? {};
    const after: Record<string, string> = migrated[section] ?? {};
    for (const name of Object.keys(before)) if (!(name in after)) swap.remove.push({ name, kind });
    for (const [name, range] of Object.entries(after)) if (before[name] !== range) swap.add.push({ name, range, kind });
  }
  return swap;
}

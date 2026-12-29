import { dependencies, semver } from "codemod/deps";
import { files } from "codemod/files";
import { CONFIG_NAMES, UNSUPPORTED_CONFIG_NAMES } from "./config-names.ts";
import { readConfig, configMembers, configOptionOf, configProofProblem, configRequire, configScopeProblem, configPluginProof, opaqueConfigSyntax, spreadKeys, wrapperPageExtensions } from "./config.ts";
import { unknownFact, type UnknownFact } from "./facts.ts";
import { parseFile, propertyName } from "./syntax.ts";
import {
  appRouteFile,
  DEFAULT_PAGE_EXTENSIONS,
  pagesRouteFile,
  type RouteFile,
} from "./paths.ts";

/** The Next.js major this model reads and writes. */
export const MAJOR = 16;

/** The request-boundary files, newest spelling first: proxy.ts, and middleware.ts, which 16 still runs (deprecated). */
export const BOUNDARY_FILES = ["proxy", "middleware"] as const;
export type BoundaryKind = (typeof BOUNDARY_FILES)[number];

/** One Next.js app in the target: a package that depends on `next`. */
export interface NextApp {
  /** The package directory, relative to the target ("." for the root). */
  dir: string;
  /** Its package.json, relative to the target. */
  manifest: string;
  /** The range its package.json declares for `next`. */
  range: string;
  /** The major of `version`: 16, unless the model was created with `checkVersion: false`. */
  major: number;
  /** The exact version the lockfile installs, else the lowest the range takes. */
  version: string;
  /** `app` or `src/app` under `dir`, relative to the target; null without an app router. */
  appDir: string | null;
  /** `pages` or `src/pages`; null without a pages router. */
  pagesDir: string | null;
  /** An app-owned next.config.*, relative to the target; never an ancestor's shared config. */
  configFile: string | null;
  /** The effective next.config.* when it lives in an ancestor of the app, read-only for this app. */
  inheritedConfigFile?: string | null;
  /** Known extensions, or the provisional inner literal/Next defaults when wrapped or unreadable. */
  pageExtensions: string[];
  pageExtensionsUnknown: UnknownFact | null;
  /** The default pageExtensions assumed because a config wrapper's package isn't installed to read. */
  pageExtensionsAssumed?: UnknownFact | null;
}

export interface NextOptions {
  /** `false` reads files whatever major their package.json declares. Default `true`: a file on another major throws. */
  checkVersion?: boolean;
}

export function supportedNextConfig(file: string): boolean {
  return CONFIG_NAMES.some(name => name === file.split("/").at(-1));
}

/** The engine's view, bounded by the target. A writer must also check the physical ancestor chain. */
export function findNextConfig(dir: string): string | null {
  for (const names of [CONFIG_NAMES, UNSUPPORTED_CONFIG_NAMES]) {
    for (let parent: string | null = dir; parent !== null; parent = parentDir(parent)) {
      for (const name of names) {
        const candidate = join(parent, name);
        if (files.exists(candidate)) return candidate;
      }
    }
  }
  return null;
}

/** Re-read the current next.config, without depending on the cached app inventory. */
export function readPageExtensions(dir: string) {
  const configFile = findNextConfig(dir);
  return { configFile, ...(configFile ? pageExtensionsIn(configFile, dir) :
    { pageExtensions: [...DEFAULT_PAGE_EXTENSIONS], pageExtensionsUnknown: null, pageExtensionsAssumed: null }) };
}

function join(dir: string, path: string): string {
  return dir === "." || dir === "" ? path : `${dir}/${path}`;
}

function parentDir(path: string): string | null {
  if (path === "." || path === "") return null;
  const i = path.lastIndexOf("/");
  return i < 0 ? "." : path.slice(0, i);
}

/** A literal `pageExtensions` array on the actual config object, not strings elsewhere in the file. */
function pageExtensionsIn(file: string, appDir: string): Pick<NextApp, "pageExtensions" | "pageExtensionsUnknown" | "pageExtensionsAssumed"> {
  let assumed: UnknownFact | null = null;
  let wrapperUnknown: UnknownFact | null = null;
  const result = (flag: UnknownFact | null, extensions = [...DEFAULT_PAGE_EXTENSIONS]) =>
    ({ pageExtensions: extensions, pageExtensionsUnknown: flag, pageExtensionsAssumed: flag ? null : assumed });
  if (!supportedNextConfig(file)) return result(unknownFact(file, 1, "Next.js does not support this next.config extension"));
  const root = parseFile(file).root();
  const requireProof = configRequire(root);
  const scopeProblem = configScopeProblem(root, requireProof);
  if (scopeProblem) return result(unknownFact(file, scopeProblem.node.range().start.line + 1,
    `cannot prove pageExtensions: ${scopeProblem.why}`));
  const config = readConfig(root, file);
  if (!config) return result(unknownFact(file, 1, "cannot determine pageExtensions: no single static config object"));
  const syntax = opaqueConfigSyntax(root);
  if (syntax) wrapperUnknown = unknownFact(file, syntax.range().start.line + 1,
    syntax.kind() === "computed_property_name" ? "spread or computed option may set pageExtensions"
      : "cannot prove pageExtensions: the config contains an escaped name or unreadable syntax");
  // A plugin the config is wrapped in runs last: one whose code can set pageExtensions decides them.
  const line = config.node.range().start.line + 1;
  const configDir = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : ".";
  const intl = configDir === appDir ? configPluginProof(root, configDir, config) : null;
  let allReadOnly = config.wrappers.length > 0;
  for (const wrapper of config.wrappers) {
    const found = intl && !intl.maySet.has("pageExtensions") ? { sets: false as const, readOnly: true } : wrapperPageExtensions(root, file, wrapper);
    if (found.sets) {
      wrapperUnknown ??= unknownFact(file, line, found.why);
      break;
    }
    if (!found.readOnly) allReadOnly = false;
    if (found.uninstalled && !assumed) assumed = unknownFact(file, line, `${wrapper} (from ${found.uninstalled}, not installed, or a symlink the migration doesn't follow) wasn't read`);
  }
  const option = configOptionOf(config, "pageExtensions");
  const members = configMembers(config.node);
  const opaque = members.find(node => {
    const key = node.kind() === "shorthand_property_identifier" ? node : node.field("key") ?? node.field("name");
    // An imported config whose keys are known (under every condition) can't set pageExtensions unless it names it.
    return node.kind() === "spread_element" ? spreadKeys(node)?.has("pageExtensions") !== false : propertyName(key) === null;
  });
  if (opaque && !wrapperUnknown) wrapperUnknown = unknownFact(file, opaque.range().start.line + 1, "spread or computed option may set pageExtensions");
  if (option && (!Array.isArray(option.value) || !option.value.length || !option.value.every((ext) => typeof ext === "string" && ext.length > 0))) {
    return result(wrapperUnknown ?? unknownFact(file, option.node.range().start.line + 1, "cannot determine pageExtensions statically; expected a non-empty array of strings"));
  }
  if ((!config.wrappers.length || allReadOnly) && !wrapperUnknown) {
    const unproved = configProofProblem(root, undefined, requireProof, allReadOnly, intl);
    if (unproved) wrapperUnknown = unknownFact(file, unproved.range().start.line + 1,
      "cannot prove pageExtensions: an unproved statement, expression or config reference may change them");
  }
  // Preserve explicitly named routes (such as MDX) as provisional inventory. This does not
  // prove what the wrapper handed to Next. Convention readers must still use the stricter rule.
  return result(wrapperUnknown, option ? option.value as string[] : undefined);
}

const appCache = new Map<string, NextApp | null>();

/**
 * Forget the apps read so far, so the next read sees the target as it is now: after an install, a
 * next.config plugin that wasn't installed (pageExtensionsAssumed) can be read.
 */
export function forgetApps(): void {
  appCache.clear();
}

/**
 * The Next.js app whose package directory is `dir`, or null when its
 * package.json doesn't declare `next`. Whatever major it declares.
 */
export function appAt(dir: string): NextApp | null {
  if (appCache.has(dir)) return appCache.get(dir)!;
  const pkg = dependencies().package(dir);
  const decl = pkg && pkg.dir === dir ? pkg.declaration("next") : undefined;
  let app: NextApp | null = null;
  if (decl) {
    const installed = (() => {
      try {
        const version = decl.installed()?.version ?? null;
        return version && decl.accepts(version) !== false ? version : null;
      } catch {
        return null;
      }
    })();
    const version = installed ?? decl.minVersion() ?? semver.coerce(decl.range) ?? "";
    const { configFile: effectiveConfig, ...extensions } = readPageExtensions(dir);
    const inheritedConfigFile = effectiveConfig && parentDir(effectiveConfig) !== dir ? effectiveConfig : null;
    const routerDir = (name: string) =>
      [join(dir, name), join(dir, `src/${name}`)].find((p) => files.exists(p)) ?? null;
    app = {
      dir,
      manifest: pkg!.manifest,
      range: decl.range,
      major: semver.major(version) ?? NaN,
      version,
      appDir: routerDir("app"),
      pagesDir: routerDir("pages"),
      configFile: inheritedConfigFile ? null : effectiveConfig,
      ...(inheritedConfigFile ? { inheritedConfigFile } : {}),
      ...extensions,
    };
  }
  appCache.set(dir, app);
  return app;
}

/** Throws when `app` isn't on Next.js 16, naming `file` and the declared range. */
function checkMajor(app: NextApp, file: string, options: NextOptions): NextApp {
  if (options.checkVersion !== false && app.major !== MAJOR) {
    throw new Error(
      `${file}: ${app.manifest} declares next ${app.range} (${app.version || "no readable version"}), and this model reads Next.js ${MAJOR}. Pass next({ checkVersion: false }) to read it anyway.`,
    );
  }
  return app;
}

/**
 * The Next.js app a file belongs to: the nearest package at or above it
 * whose package.json declares `next`. Throws when there is none, or when it
 * isn't on Next.js 16 (unless `checkVersion: false`).
 */
export function appOf(file: string, options: NextOptions = {}): NextApp {
  let dir = parentDir(file);
  while (dir !== null) {
    if (files.exists(join(dir, "package.json"))) {
      const app = appAt(dir);
      if (app) return checkMajor(app, file, options);
    }
    dir = parentDir(dir);
  }
  throw new Error(`${file}: no package.json at or above it declares next`);
}

/** Every Next.js 16 app in the target (every app, with `checkVersion: false`). */
export function findApps(options: NextOptions = {}): NextApp[] {
  return dependencies()
    .packages({ all: true })
    .filter((pkg) => pkg.declaration("next"))
    .map((pkg) => appAt(pkg.dir))
    .filter((app): app is NextApp => !!app && (options.checkVersion === false || app.major === MAJOR));
}

/** The route file `file` is in its app, or null. */
export function routeFileOf(file: string, app: NextApp): RouteFile | null {
  return (app.appDir ? appRouteFile(file, app.appDir, app.pageExtensions) : null)
    ?? (app.pagesDir ? pagesRouteFile(file, app.pagesDir, app.pageExtensions) : null);
}

/** Every route file of an app, app router first, by path. */
export function routeFiles(app: NextApp): RouteFile[] {
  const out: RouteFile[] = [];
  for (const [dir, read] of [[app.appDir, appRouteFile], [app.pagesDir, pagesRouteFile]] as const) {
    if (!dir) continue;
    for (const file of files.list(`${dir}/**/*`)) {
      const route = read(file, dir, app.pageExtensions);
      if (route) out.push(route);
    }
  }
  return out;
}

/** The request-boundary file of an app (proxy.ts first, then middleware.ts), or null. */
export function boundaryFile(app: NextApp): { file: string; kind: BoundaryKind } | null {
  for (const kind of BOUNDARY_FILES) {
    for (const base of [app.dir, join(app.dir, "src")]) {
      for (const ext of app.pageExtensions) {
        const file = join(base, `${kind}.${ext}`);
        if (files.exists(file)) return { file, kind };
      }
    }
  }
  return null;
}

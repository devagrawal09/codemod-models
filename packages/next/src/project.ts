// Which Next.js app a file belongs to, which major it is on, and where its routers are.
import { dependencies, semver } from "codemod/deps";
import { files } from "codemod/files";
import {
  appRouteFile,
  DEFAULT_PAGE_EXTENSIONS,
  pagesRouteFile,
  type RouteFile,
} from "./paths.ts";

/** The majors this model knows: Next.js's current and previous. */
export const SUPPORTED_MAJORS = [15, 16] as const;
export type Major = (typeof SUPPORTED_MAJORS)[number];

/**
 * What changes between the majors, in one place. Helpers read these instead
 * of checking the major themselves.
 */
export const MAJORS: Record<Major, {
  /** The request-boundary file and its export, newest spelling first. 16 still runs `middleware`, deprecated. */
  boundaryFiles: readonly ("proxy" | "middleware")[];
  /** `cookies()`, `headers()`, `draftMode()`, `params`, `searchParams`: must be awaited, or may still be read synchronously (deprecated). */
  requestApis: "async" | "sync-deprecated";
  /** The cache tag and life functions of `next/cache`. */
  cacheTag: string;
  cacheLife: string;
}> = {
  15: {
    boundaryFiles: ["middleware"],
    requestApis: "sync-deprecated",
    cacheTag: "unstable_cacheTag",
    cacheLife: "unstable_cacheLife",
  },
  16: {
    boundaryFiles: ["proxy", "middleware"],
    requestApis: "async",
    cacheTag: "cacheTag",
    cacheLife: "cacheLife",
  },
};

/** One Next.js app in the target: a package that depends on `next`. */
export interface NextApp {
  /** The package directory, relative to the target ("." for the root). */
  dir: string;
  major: Major;
  /** The exact version the lockfile installs, else the lowest the range takes. */
  version: string;
  /** `app` or `src/app` under `dir`, relative to the target; null without an app router. */
  appDir: string | null;
  /** `pages` or `src/pages`; null without a pages router. */
  pagesDir: string | null;
  /** next.config.*, relative to the target; null without one. */
  configFile: string | null;
  /** From next.config's `pageExtensions` when it is a literal array, else Next.js's default. */
  pageExtensions: string[];
}

export interface NextOptions {
  /** Force a major instead of reading it from the manifest. */
  version?: number;
}

const CONFIG_NAMES = ["next.config.ts", "next.config.mts", "next.config.mjs", "next.config.js", "next.config.cjs"];

function join(dir: string, path: string): string {
  return dir === "." || dir === "" ? path : `${dir}/${path}`;
}

function parentDir(path: string): string | null {
  if (path === "." || path === "") return null;
  const i = path.lastIndexOf("/");
  return i < 0 ? "." : path.slice(0, i);
}

function checkMajor(major: number, where: string): Major {
  if (!(SUPPORTED_MAJORS as readonly number[]).includes(major)) {
    throw new Error(
      `${where}: Next.js ${major} is not covered; this model knows Next.js ${SUPPORTED_MAJORS.join(" and ")}. Pass next({ version }) to force one.`,
    );
  }
  return major as Major;
}

/** The literal `pageExtensions` array in a config's text, else null. */
function pageExtensionsIn(text: string): string[] | null {
  const match = text.match(/pageExtensions\s*:\s*\[([^\]]*)\]/);
  if (!match) return null;
  const items = [...match[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
  return items.length ? items : null;
}

const appCache = new Map<string, NextApp | null>();

/**
 * The Next.js app whose package directory is `dir`, or null when its
 * package.json doesn't declare `next`.
 */
export function appAt(dir: string, options: NextOptions = {}): NextApp | null {
  const key = `${dir}\0${options.version ?? ""}`;
  if (appCache.has(key)) return appCache.get(key)!;
  const pkg = dependencies().package(dir);
  const decl = pkg && pkg.dir === dir ? pkg.declaration("next") : undefined;
  let app: NextApp | null = null;
  if (decl) {
    const installed = (() => {
      try {
        return decl.installed()?.version ?? null;
      } catch {
        return null;
      }
    })();
    const version = installed ?? decl.minVersion() ?? semver.coerce(decl.range) ?? "";
    const major = options.version ?? semver.major(version) ?? NaN;
    const configFile = CONFIG_NAMES.map((n) => join(dir, n)).find((p) => files.exists(p)) ?? null;
    const routerDir = (name: string) =>
      [join(dir, name), join(dir, `src/${name}`)].find((p) => files.exists(p)) ?? null;
    app = {
      dir,
      major: checkMajor(major, pkg!.manifest),
      version,
      appDir: routerDir("app"),
      pagesDir: routerDir("pages"),
      configFile,
      pageExtensions: (configFile && pageExtensionsIn(files.read(configFile))) || [...DEFAULT_PAGE_EXTENSIONS],
    };
  }
  appCache.set(key, app);
  return app;
}

/**
 * The Next.js app a file belongs to: the nearest package at or above it
 * whose package.json declares `next`. Throws when there is none.
 */
export function appOf(file: string, options: NextOptions = {}): NextApp {
  let dir = parentDir(file);
  while (dir !== null) {
    if (files.exists(join(dir, "package.json"))) {
      const app = appAt(dir, options);
      if (app) return app;
    }
    dir = parentDir(dir);
  }
  throw new Error(`${file}: no package.json at or above it declares next`);
}

/** Every Next.js app in the target (every package.json that declares `next`). */
export function findApps(options: NextOptions = {}): NextApp[] {
  return dependencies()
    .packages({ all: true })
    .filter((pkg) => pkg.declaration("next"))
    .map((pkg) => appAt(pkg.dir, options)!)
    .filter(Boolean);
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

/** The request-boundary file (proxy.ts or middleware.ts) of an app, or null. */
export function boundaryFile(app: NextApp): { file: string; kind: "proxy" | "middleware" } | null {
  for (const kind of MAJORS[app.major].boundaryFiles) {
    for (const base of [app.dir, join(app.dir, "src")]) {
      for (const ext of app.pageExtensions) {
        const file = join(base, `${kind}.${ext}`);
        if (files.exists(file)) return { file, kind };
      }
    }
  }
  return null;
}

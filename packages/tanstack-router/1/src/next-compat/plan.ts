/** One folder of a Next.js app router path, as the Next.js model reads it. */
export interface NextSegment {
  raw: string;
  kind: "static" | "dynamic" | "catchAll" | "optionalCatchAll" | "group" | "slot" | "intercept" | "private";
  name: string;
}

/** One app router file to place. The Next.js model's `appRouterFiles()` gives these. */
export interface NextRouteFile {
  kind: string;
  /** Relative to the app, `/` separators: `src/app/(auth)/login/page.tsx`. */
  file: string;
  routesDir: string;
  path: string;
  segments: NextSegment[];
  slot: string | null;
}

/** How a Next param is rebuilt from TanStack's params: `id`, or `slug` from `_splat`. */
export interface ParamSource {
  name: string;
  from: "param" | "splat" | "optionalSplat" | "none";
}

/** One file route to write, and the Next.js files it renders or calls. */
export interface PlannedRoute {
  /** `page` (has a component), `layout` (wraps children), `handler` (server route only). */
  kind: "root" | "page" | "layout" | "handler";
  /** Route file, relative to the app: `src/routes/_auth/login/index.tsx`. */
  routeFile: string;
  /** The id `createFileRoute` takes: `/_auth/login/`. */
  id: string;
  /** The Next file the route renders or calls. */
  source: string;
  /** Files that decorate this route: loading, error, not-found. */
  pending: string | null;
  error: string | null;
  notFound: string | null;
  params: ParamSource[];
  /** The root route when Next.js's root layout (`source`) sits under a segment and stays a layout route of its own. */
  nestedRoot?: boolean;
}

export interface Plan {
  routes: PlannedRoute[];
  /** Files the plan does not place, with why (parallel slots, templates...). */
  skipped: { file: string; why: string }[];
}

export interface PlanOptions {
  /** The app's directory, relative to the target: routes go to `src/routes` under it unless `routesDir` says otherwise. */
  app?: string;
  routesDir?: string;
  /** Layouts that render `<html>`. When no layout sits at the app directory's root, the shallowest of these gives the document. */
  documentLayouts?: readonly string[];
}

/** TanStack Router's default routes directory, under an app's directory. */
export const ROUTES_DIR = "src/routes";

/**
 * Where each Next.js app router file lands in a TanStack Router file route tree: route groups
 * become pathless layouts, `[id]` becomes `$id`, catch-alls become splats, and loading, error and
 * not-found files decorate the route at their folder.
 */
export function planFileRoutes(files: NextRouteFile[], options: PlanOptions = {}): Plan {
  const app = options.app === undefined || options.app === "." || options.app === "" ? "" : `${options.app}/`;
  const routesDir = options.routesDir ?? `${app}${ROUTES_DIR}`;
  const plan = planRoutes(files, routesDir);
  if (plan.routes.some((route) => route.kind === "root")) return plan;
  const documents = options.documentLayouts ?? [];
  const nested = plan.routes
    .filter((route) => route.kind === "layout" && documents.includes(route.source))
    .sort((a, b) => a.source.split("/").length - b.source.split("/").length)[0];
  if (!nested) return plan;
  const root = { ...nested, kind: "root" as const, routeFile: `${routesDir}/__root.tsx`, id: "__root__", pending: null, error: null, notFound: null, nestedRoot: true };
  return { ...plan, routes: [...plan.routes, root].sort((a, b) => a.routeFile.localeCompare(b.routeFile)) };
}

export function planRoutes(files: NextRouteFile[], routesRoot = "src/routes"): Plan {
  const app = files.filter((f) => f.file.includes("/app/") || f.file.startsWith("app/"));
  const layoutDirs = new Set(app.filter((f) => f.kind === "layout").map((f) => dirOf(f)));
  const routes: PlannedRoute[] = [];
  const skipped: Plan["skipped"] = [];

  const decorate = (dir: string, kind: string) => app.find((f) => f.kind === kind && dirOf(f) === dir && f.slot === null)?.file ?? null;

  for (const file of app) {
    if (file.slot !== null) {
      skipped.push({ file: file.file, why: `parallel route slot @${file.slot}` });
      continue;
    }
    if (file.segments.some((s) => s.kind === "intercept")) {
      skipped.push({ file: file.file, why: "intercepting route" });
      continue;
    }
    const dir = dirOf(file);
    if (file.kind === "layout" && file.segments.length === 0) {
      routes.push({
        kind: "root",
        routeFile: `${routesRoot}/__root.tsx`,
        id: "__root__",
        source: file.file,
        pending: null,
        error: null,
        notFound: decorate(dir, "not-found"),
        params: [],
      });
      continue;
    }
    if (file.kind !== "page" && file.kind !== "layout" && file.kind !== "route") continue;

    const variants = expandOptional(file.segments);
    for (const segments of variants) {
      const dirs = segments.map((s) => dirName(s, segmentDir(file, s), layoutDirs));
      const params = paramSources(file.segments, segments);
      if (file.kind === "page") {
        const idDirs = idSegments(dirs);
        const splat = dirs.at(-1) === "$" && !decorate(dir, "layout");
        routes.push({
          kind: "page",
          routeFile: splat ? [routesRoot, ...dirs.slice(0, -1), "$.tsx"].join("/") : [routesRoot, ...dirs, "index.tsx"].join("/"),
          id: splat ? `/${idDirs.join("/")}` : `/${idDirs.join("/")}${idDirs.length ? "/" : ""}`,
          source: file.file,
          pending: decorate(dir, "loading"),
          error: decorate(dir, "error"),
          notFound: null,
          params,
        });
      } else {
        const idDirs = idSegments(dirs);
        const leaf = file.kind === "layout" ? "route.tsx" : params.some((p) => p.from === "none") ? "index.ts" : "route.ts";
        routes.push({
          kind: file.kind === "route" ? "handler" : "layout",
          routeFile: [routesRoot, ...dirs, leaf].join("/"),
          id: `/${idDirs.join("/")}${leaf === "index.ts" ? "/" : ""}`,
          source: file.file,
          pending: null,
          error: file.kind === "layout" ? null : null,
          notFound: file.kind === "layout" ? decorate(dir, "not-found") : null,
          params,
        });
      }
    }
  }
  return { routes: routes.sort((a, b) => a.routeFile.localeCompare(b.routeFile)), skipped };
}

/** Route id segments: `[.]` escapes become dots. A `(group)` folder stays in the id, as TanStack Router's generator writes it, though not in the URL. */
function idSegments(dirs: string[]): string[] {
  return dirs.map((d) => d.replace(/\[\.\]/g, "."));
}

function dirOf(file: NextRouteFile): string {
  return file.file.slice(0, file.file.lastIndexOf("/"));
}

/** The app directory a segment belongs to, so groups can be checked for a layout. */
function segmentDir(file: NextRouteFile, segment: NextSegment): string {
  const index = file.segments.indexOf(segment);
  return [file.routesDir, ...file.segments.slice(0, index + 1).map((s) => s.raw)].join("/");
}

function dirName(segment: NextSegment, appDir: string, layoutDirs: Set<string>): string {
  switch (segment.kind) {
    case "static":
      return segment.name.replace(/\./g, "[.]");
    case "dynamic":
      return `$${segment.name}`;
    case "catchAll":
    case "optionalCatchAll":
      return "$";
    case "group":
      return layoutDirs.has(appDir) ? `_${segment.name}` : `(${segment.name})`;
    default:
      throw new Error(`no TanStack segment for ${segment.raw}`);
  }
}

/** `[[...x]]` serves both with and without the segment: one route each. */
function expandOptional(segments: NextSegment[]): NextSegment[][] {
  const index = segments.findIndex((s) => s.kind === "optionalCatchAll");
  if (index < 0) return [segments];
  return [segments.slice(0, index), segments];
}

function paramSources(all: NextSegment[], used: NextSegment[]): ParamSource[] {
  const out: ParamSource[] = [];
  for (const segment of all) {
    if (segment.kind === "dynamic") out.push({ name: segment.name, from: "param" });
    if (segment.kind === "catchAll") out.push({ name: segment.name, from: "splat" });
    if (segment.kind === "optionalCatchAll") out.push({ name: segment.name, from: used.includes(segment) ? "optionalSplat" : "none" });
  }
  return out;
}

/** The expression that rebuilds Next's `params` object from TanStack's `params`. */
export function paramsExpression(params: ParamSource[], from = "params"): string {
  if (!params.length) return "{}";
  const fields = params.map((p) => {
    const key = /^[A-Za-z_$][\w$]*$/.test(p.name) ? p.name : JSON.stringify(p.name);
    switch (p.from) {
      case "param":
        return `${key}: ${from}${key === p.name ? `.${p.name}` : `[${key}]`}`;
      case "splat":
        return `${key}: (${from}._splat ?? "").split("/")`;
      case "optionalSplat":
        return `${key}: ${from}._splat ? ${from}._splat.split("/") : undefined`;
      case "none":
        return `${key}: undefined`;
    }
  });
  return `{ ${fields.join(", ")} }`;
}

/** Import path from one file to another, both relative to the target, without the extension. */
export function relativeImport(fromFile: string, toFile: string): string {
  const from = fromFile.split("/").slice(0, -1);
  const to = toFile.replace(/\.(tsx?|jsx?|mjs)$/, "").split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rest = to.slice(i).join("/");
  return up === 0 ? `./${rest}` : `${"../".repeat(up)}${rest}`;
}

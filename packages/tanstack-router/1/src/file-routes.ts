/** The routes directory the Router's generator reads by default, under an app's directory. */
export const ROUTES_DIR = "src/routes";

/** The root route's file, in the routes directory. */
export const ROOT_ROUTE_FILE = "__root.tsx";

/** The id the root route has. */
export const ROOT_ROUTE_ID = "__root__";

function escapeLabel(name: string): string {
  if (!name || /[\\/#?[\]{}()]/.test(name) || name.endsWith("_")) {
    throw new Error(`no unambiguous TanStack route label for ${JSON.stringify(name)}`);
  }
  return name.replace(/\./g, "[.]");
}

/**
 * How a folder or file name of the routes directory spells each kind of path segment.
 *
 * ```ts
 * const { param, splat, pathlessLayout } = routeSegment;
 * [pathlessLayout("auth"), "users", param("id"), splat()].join("/"); // "_auth/users/$id/$"
 * ```
 */
export const routeSegment = {
  /** A literal segment with a round-trippable route id. Dot and leading dash need escaping. */
  literal: (name: string): string => {
    if (!name || name === "." || name === ".." || /^[_$]|_$|^\(.*\)$|[\\/#?[\]{}]/.test(name)) {
      throw new Error(`routeSegment.literal(): no unambiguous TanStack file-route id for ${JSON.stringify(name)}`);
    }
    return ["index", "route", "lazy"].includes(name) ? `[${name}]` : name.replace(/\./g, "[.]").replace(/^-/, "[-]");
  },
  /** A path param: `$id`. */
  param: (name: string): string => {
    if (!name || /[.\\/#?[\]{}$]/.test(name) || name.endsWith("_")) {
      throw new Error(`routeSegment.param(): no unambiguous TanStack file-route parameter for ${JSON.stringify(name)}`);
    }
    return `$${name}`;
  },
  /** The rest of the path, read as `params._splat`: `$`. */
  splat: (): string => "$",
  /** A layout route that adds nothing to the URL: `_auth`. */
  pathlessLayout: (name: string): string => `_${escapeLabel(name)}`,
  /** A folder that only groups routes: `(marketing)`. It stays in route ids, not in URLs. */
  group: (name: string): string => `(${escapeLabel(name)})`,
};

/** What a route file is to its folder: the index route, the folder's own route (a layout or a server route), or the splat route beside it. */
export type RouteFileRole = "index" | "route" | "splat";

/** The route file for a folder of the routes directory: `index.tsx`, `route.tsx`, or `$.tsx` in the folder above. */
export function routeFilePath(routesDir: string, folders: readonly string[], role: RouteFileRole, extension: "tsx" | "ts" = "tsx"): string {
  const name = role === "splat" ? routeSegment.splat() : role;
  return [routesDir, ...folders, `${name}.${extension}`].join("/");
}

/** The id `createFileRoute` takes: undo escapes and append the index slash or splat segment. */
export function routeIdOfFolders(folders: readonly string[], role: RouteFileRole = "route"): string {
  const path = folders.map((folder) => folder.replace(/\[([^\]]+)\]/g, "$1"));
  // Existing callers may already have the splat in the folder list.
  if (role === "splat" && path.at(-1) !== "$") path.push("$");
  return `/${path.join("/")}${role === "index" && path.length ? "/" : ""}`;
}

/** The route options a file route or the root route takes, in the order they are usually written. */
export type RouteOptionName =
  | "beforeLoad"
  | "validateSearch"
  | "loaderDeps"
  | "loader"
  | "staleTime"
  | "head"
  | "shellComponent"
  | "pendingComponent"
  | "errorComponent"
  | "notFoundComponent"
  | "component"
  | "server";

/** One route option as code, or a note: a comment line among the options. */
export type RouteOption = { name: RouteOptionName; value: string } | { note: string };

function optionLines(options: readonly RouteOption[]): string {
  return options.map((option) => ("note" in option ? option.note.split(/\r\n|[\n\r\u2028\u2029]/).map(line => `  // ${line}\n`).join("") : `  ${option.name}: ${option.value},\n`)).join("");
}

/** The `export const Route = createFileRoute(id)({ ... })` statement of a route file. */
export function fileRouteStatement(id: string, options: readonly RouteOption[]): string {
  return `export const Route = createFileRoute(${JSON.stringify(id)})({\n${optionLines(options)}});\n`;
}

/** The `export const Route = createRootRouteWithContext<Context>()({ ... })` statement of the root route file. */
export function rootRouteStatement(contextType: string, options: readonly RouteOption[]): string {
  return `export const Route = createRootRouteWithContext<${contextType}>()({\n${optionLines(options)}});\n`;
}

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { contains, findProjectsIn, type Project, type ProjectOptions } from "./project.ts";
import { discoverRoutes, type FileRoute } from "./routes.ts";
import { languageOf } from "./bindings.ts";
import { findBeforeLoads, findLoaders, findRouteDefinitions, findSearchValidators, routeOptionOf } from "./read.ts";
import { addRoute, canAddRoute, canRemoveRoute, moveRoute, removeRoute, setRouteOption, type AddRouteOptions, type MoveRouteOptions } from "./write.ts";
import { symbols } from "codemod/semantic";
import { routerApiOf, firstArgument, stringValue } from "./bindings.ts";
import { fileRouteStatement, rootRouteStatement, routeFilePath, routeIdOfFolders, routeSegment } from "./file-routes.ts";

export { ROOT_ROUTE_FILE, ROOT_ROUTE_ID, ROUTES_DIR, fileRouteStatement, rootRouteStatement, routeFilePath, routeIdOfFolders, routeSegment } from "./file-routes.ts";
export type { RouteFileRole, RouteOption, RouteOptionName, RouteSegmentSpelling, UnknownRouteSegment } from "./file-routes.ts";
export { fullPathOfId, toOfId, paramsOfId, routeIdOfFile, fileForRoutePath } from "./paths.ts";
export { findRouteDefinitions, routeOptionOf, findLoaders, findBeforeLoads, findSearchValidators } from "./read.ts";
export { setRouteOption } from "./write.ts";
export { isRouterPackage } from "./adapter.ts";
export type { RouterAdapter, RouterAdapterApi, RouteComponentText } from "./adapter.ts";
export type { Project, RouterConfig } from "./project.ts";
export type { FileRoute } from "./routes.ts";
export type { RouteDefinition, Loader, BeforeLoad, SearchValidator } from "./read.ts";
export type { AddRouteOptions, MoveRouteOptions } from "./write.ts";

export interface TanstackRouterOptions extends ProjectOptions {
  /** The package directory to work in when the target has several router projects. */
  project?: string;
}

const KNOWN = new Set(["adapters", "checkVersion", "config", "project"]);

/**
 * The TanStack Router model: the route tree, path syntax, file routes, loaders, `beforeLoad` and
 * search validation, which are the same in every UI library. Call it inside a step (a
 * `forEachFile` callback or a function step) with the adapters to look for; it finds every
 * package that declares one of them, its major and its generator options. An adapter model
 * calls it with its own adapter and adds the
 * library's components and hooks.
 */
export function tanstackRouter(options: TanstackRouterOptions) {
  for (const key of Object.keys(options ?? {})) {
    if (!KNOWN.has(key)) throw new Error(`tanstackRouter(): unknown option '${key}' (known: ${[...KNOWN].join(", ")})`);
  }
  if (!options?.adapters?.length) {
    throw new Error("tanstackRouter(): pass { adapters }, or call the adapter model of the app's UI library, which does");
  }
  const packages = options.adapters.map((adapter) => adapter.packageName).join(", ");
  const all = findProjectsIn(options);
  const projects = options.project !== undefined ? all.filter((p) => p.dir === options.project) : all;
  if (options.project !== undefined && projects.length === 0) {
    throw new Error(`tanstackRouter({ project: '${options.project}' }): no package there declares a TanStack Router adapter`);
  }
  const routeCache = new Map<string, FileRoute[]>();
  const routesOf = (project: Project) => {
    let routes = routeCache.get(project.dir);
    if (!routes) routeCache.set(project.dir, (routes = discoverRoutes(project)));
    return routes;
  };

  /** The one project to edit: the only one, the one named by `{ project }`, or the one a path is in. */
  const target = (path?: string): Project => {
    if (path) {
      const found = projects.find((p) => contains(p.dir, path));
      if (found) return found;
    }
    if (projects.length === 1) return projects[0]!;
    if (projects.length === 0) throw new Error(`tanstackRouter(): no package in the target declares ${packages}`);
    throw new Error(`tanstackRouter(): ${projects.length} router projects (${projects.map((p) => p.dir).join(", ")}); pass { project } to pick one`);
  };

  const projectOfFile = (file: string) => projects.find((p) => contains(p.dir, file)) ?? null;

  /** Every file route of every project (or of the project a path is in). */
  function findRoutes(path?: string): FileRoute[] {
    return (path ? [target(path)] : projects).flatMap(routesOf);
  }

  /**
   * The file route `node` belongs to or names: a node in a route file, a
   * `Route` imported from one, or `getRouteApi('<id>')`.
   */
  function routeOf(node: SgNode): FileRoute | null {
    const file = node.getRoot().relativeFilename();
    const project = projectOfFile(file);
    if (node.kind() === "call_expression" && routerApiOf(node.field("function")) === "getRouteApi") {
      const id = stringValue(firstArgument(node));
      return id && project ? (routesOf(project).find((r) => r.id === id) ?? null) : null;
    }
    if (node.kind() === "identifier") {
      try {
        const def = symbols(languageOf(file)).definition.get(node)?.[0]?.node;
        const defFile = def?.getRoot().relativeFilename();
        if (def && defFile && defFile !== file) {
          const rel = defFile;
          const p = projectOfFile(rel);
          const hit = p && routesOf(p).find((r) => r.file === rel || r.lazyFile === rel);
          if (hit) return hit;
        }
      } catch {
      }
    }
    if (!project) return null;
    const rel = file;
    return routesOf(project).find((r) => r.file === rel || r.lazyFile === rel) ?? null;
  }

  return {
    /** The router packages in the target, with major, adapter and generator options. JSON, so a step can return it for `generateRouteTrees()`. */
    projects,
    findRoutes,
    routeOf,
    findRouteDefinitions,
    routeOptionOf,
    findLoaders,
    findBeforeLoads,
    findSearchValidators,
    canAddRoute: (routePath: string, opts: AddRouteOptions & { project?: string } = {}) => canAddRoute(target(opts.project), routePath, opts),
    addRoute: (routePath: string, opts: AddRouteOptions & { project?: string } = {}): CommitChange[] => addRoute(target(opts.project), routePath, opts),
    moveRoute: (from: string, toPath: string, opts: MoveRouteOptions & { project?: string } = {}): CommitChange[] => moveRoute(target(opts.project), from, toPath, opts),
    canRemoveRoute: (id: string, opts: { project?: string } = {}) => canRemoveRoute(target(opts.project), id),
    removeRoute: (id: string, opts: { project?: string } = {}): CommitChange[] => removeRoute(target(opts.project), id),
    setRouteOption,
    /** How route folders and files spell path segments: `routeSegment.formatParam("id")` is `$id`. */
    routeSegment,
    routeFilePath,
    routeIdOfFolders,
    /** Route files as text, for a codemod that writes routes before the app has a router project. */
    fileRouteStatement,
    rootRouteStatement,
  };
}

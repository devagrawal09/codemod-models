import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, findApiElements, isApi } from "./bindings.ts";
import * as migrate from "./migrate.ts";
import * as read from "./read.ts";
import { detectMajor, type Major } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Change } from "./migrate.ts";
export type { Link, Navigation, ParamRead, Query, Route, Router } from "./read.ts";
export type { Major } from "./version.ts";
export { MOVED_TO_WEB, REMOVED, RENAMED } from "./modules.ts";

export interface SolidRouterOptions {
  /** Read every file as this API (1: components, 2: createRouter) instead of detecting it from package.json. */
  version?: Major;
}

/**
 * The Solid Router model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findRoutes, fullPathsOf } = solidRouter();
 * for (const route of findRoutes(root)) fullPathsOf(route); // ["/users/:id"]
 * ```
 *
 * Read helpers work on the 1.x component API and the 2.x `createRouter` API;
 * pass any node of the file, and the major is read per file. `migrate*`
 * helpers turn 1.x code into 2.x and return changes for `commitChanges()`;
 * they never commit, and throw, naming the file and line, when a rewrite
 * can't be done safely (`can*` says so first).
 */
export function solidRouter(options: SolidRouterOptions = {}) {
  for (const key of Object.keys(options)) {
    if (key !== "version") throw new Error(`solidRouter(): unknown option \`${key}\``);
  }
  if (options.version !== undefined && options.version !== 1 && options.version !== 2) {
    throw new Error(`solidRouter(): version must be 1 or 2, got ${String(options.version)}`);
  }
  /** The router API `node`'s file is written for. */
  const majorOf = (node: SgNode): Major => options.version ?? detectMajor(node);

  return {
    majorOf,

    // Read
    apiOf,
    isApi,
    findApiCalls,
    findApiElements,
    findApiUses: read.findApiUses,
    propsOf: read.propsOf,
    /** Routers: 1.x `<Router>`-style elements, 2.x `createRouter()` calls. */
    findRouters: (node: SgNode) => read.findRouters(node, majorOf(node)),
    /** Route definitions: 1.x `<Route>`s and config objects in either API. */
    findRoutes: (node: SgNode) => read.findRoutes(node, majorOf(node)),
    routeOf: (node: SgNode) => read.routeOf(node, majorOf(node)),
    fullPathsOf: (route: read.Route) => read.fullPathsOf(route, majorOf(route.node)),
    /** Links: 1.x `<A>`s, 2.x `<a href>`s. */
    findLinks: (node: SgNode) => read.findLinks(node, majorOf(node)),
    findNavigations: (node: SgNode) => read.findNavigations(node, majorOf(node)),
    findParamReads: read.findParamReads,
    findQueries: read.findQueries,

    // Write: 1.x → 2.x
    migrateImports: migrate.migrateImports,
    migrateRouter: migrate.migrateRouter,
    canMigrateRouter: (router: read.Router) => !migrate.routerProblem(router),
    migrateLink: migrate.migrateLink,
    canMigrateLink: (link: read.Link) => !migrate.linkProblem(link),
    migrateNavigate: migrate.migrateNavigate,
    canMigrateNavigate: (navigation: read.Navigation) => !migrate.navigateProblem(navigation),
    migrateCreateAsync: migrate.migrateCreateAsync,
    canMigrateCreateAsync: (call: SgNode) => !migrate.createAsyncProblem(call),
  };
}

export default solidRouter;

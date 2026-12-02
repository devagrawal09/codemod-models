import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, findApiElements, isApi } from "./bindings.ts";
import * as read from "./read.ts";
import { versionProblem } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Link, Navigation, ParamRead, Query, Route, Router } from "./read.ts";
export { ROUTER_COMPONENTS } from "./read.ts";

export interface SolidRouterOptions {
  /** `false` reads every file as the component API, whatever its package.json declares. */
  checkVersion?: boolean;
}

/**
 * The Solid Router model for the component API (`@solidjs/router` 0.10 to
 * 1.x). Call it inside a step and take what you need:
 *
 * ```ts
 * const { findRoutes, fullPathsOf } = solidRouter();
 * for (const route of findRoutes(root)) fullPathsOf(route); // ["/users/:id"]
 * ```
 *
 * Every helper first checks the file of the node it gets: it throws, naming
 * the file and the declared range, unless the nearest package.json that
 * declares `@solidjs/router` is on 0.10 to 1.x (`supports` asks without
 * throwing; `{ checkVersion: false }` skips the check).
 */
export function solidRouter(options: SolidRouterOptions = {}) {
  for (const key of Object.keys(options)) {
    if (key !== "checkVersion") throw new Error(`solidRouter(): unknown option \`${key}\``);
  }
  const checkVersion = options.checkVersion !== false;
  const check = (node: SgNode | null | undefined) => {
    if (!checkVersion || !node) return;
    const problem = versionProblem(node);
    if (problem) throw new Error(problem);
  };
  const checked =
    <A extends unknown[], R>(fn: (node: SgNode, ...rest: A) => R) =>
    (node: SgNode, ...rest: A): R => {
      check(node);
      return fn(node, ...rest);
    };

  return {
    /** Whether this model reads `node`'s file: its package declares `@solidjs/router` 0.10 to 1.x. */
    supports: (node: SgNode): boolean => versionProblem(node) === null,

    apiOf: (node: SgNode | null | undefined) => (check(node), apiOf(node)),
    isApi: (node: SgNode | null | undefined, ...names: string[]) => (check(node), isApi(node, ...names)),
    findApiCalls: checked(findApiCalls),
    findApiElements: checked(findApiElements),
    findApiUses: checked(read.findApiUses),
    propsOf: checked(read.propsOf),
    /** `<Router>`, `<HashRouter>`, `<MemoryRouter>` and `<StaticRouter>` elements. */
    findRouters: checked(read.findRouters),
    /** `<Route>` elements and route config objects. */
    findRoutes: checked(read.findRoutes),
    routeOf: checked(read.routeOf),
    fullPathsOf: (route: read.Route) => (check(route.node), read.fullPathsOf(route)),
    /** `<A>` elements. */
    findLinks: checked(read.findLinks),
    findNavigations: checked(read.findNavigations),
    findParamReads: checked(read.findParamReads),
    findQueries: checked(read.findQueries),
  };
}

export default solidRouter;

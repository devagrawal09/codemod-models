import type { SgNode } from "codemod/ast-grep";

import * as api from "./api.ts";
import { apiOf } from "./bindings.ts";
import * as links from "./links.ts";
import * as routers from "./routers.ts";
import { checkMajor } from "./version.ts";

export type {
  ComponentGuard,
  GlobalGuard,
  ReadyHook,
  RouteGuard,
  RouteRead,
  RouteVia,
  RouterCall,
  RouterMethodKind,
  RouterProperty,
  RouterVia,
  StaticUse,
} from "./api.ts";
export type { LinkProp, LinkPropName, RouterLink, RouterView } from "./links.ts";
export type { Install, RouteRecord, RouteSource, Router } from "./routers.ts";
export { COMPONENT_GUARDS, NAVIGATION_METHODS, ROUTE_PROPERTIES, ROUTER_PROPERTIES } from "./api.ts";
export { LINK_PROPS } from "./links.ts";
/** Edits on nodes of .vue blocks this model parsed, and template splices, as Edits on the .vue file. */
export { liftEdits, rewriteEdits, spliceEdits, scriptRoots, sfcOf, type Splice } from "./sfc.ts";
/** A node's file and 1-based line (a .vue file's, for a node of one of its blocks). */
export { fileOf, lineAt } from "./bindings.ts";
export { ROUTER_OPTIONS } from "./routers.ts";

export interface VueRouterOptions {
  /**
   * Check that each file's nearest package.json that declares `vue-router`
   * declares 3.x (default `true`).
   */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Vue Router 3 model. Call it inside a step and destructure what you
 * need. It reads routers, route records, guards and hooks, router calls and
 * properties, reads of the current route, and `<router-link>`/`<router-view>`
 * in .vue templates, recognizing Vue Router only through its import binding,
 * `this.$router`/`this.$route` and `$router`/`$route` in templates. Each
 * helper first checks the file it is given: the nearest package.json that
 * declares `vue-router` must declare 3.x, unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findRouters, findRouterLinks } = vueRouter();
 * ```
 */
export function vueRouter(options: VueRouterOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`vueRouter(): unknown option "${key}"`);
  }
  const checking = <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = fileNodeOf(args[0]);
      if (options.checkVersion !== false && node) checkMajor(node);
      return helper(...args);
    };

  return {
    /** The Vue Router export an expression or type name refers to (`VueRouter`, `VueRouter.START_LOCATION`, `RouteConfig`), or null. */
    apiOf: checking(apiOf),
    isRouter: checking(api.isRouter),
    routerVia: checking(api.routerVia),
    isRoute: checking(api.isRoute),
    routeVia: checking(api.routeVia),

    findRouters: checking(routers.findRouters),
    isRouterConstruction: checking(routers.isRouterConstruction),
    findInstalls: checking(routers.findInstalls),
    findRouteRecords: checking(routers.findRouteRecords),
    routeRecordOf: checking(routers.routeRecordOf),
    isRouteShaped: checking(routers.isRouteShaped),

    findRouterCalls: checking(api.findRouterCalls),
    findRouterProperties: checking(api.findRouterProperties),
    findStaticUses: checking(api.findStaticUses),
    findGlobalGuards: checking(api.findGlobalGuards),
    findHooks: checking(api.findHooks),
    findComponentGuards: checking(api.findComponentGuards),
    findRouteGuards: checking(api.findRouteGuards),
    findRouteReads: checking(api.findRouteReads),

    findRouterLinks: checking(links.findRouterLinks),
    findRouterViews: checking(links.findRouterViews),
  };
}

/** The node whose file a helper reads: its first argument, or that record's `node`. */
function fileNodeOf(argument: unknown): SgNode | null {
  if (isNode(argument)) return argument;
  const node = (argument as { node?: unknown } | null | undefined)?.node;
  return isNode(node) ? node : null;
}

function isNode(value: unknown): value is SgNode {
  return typeof (value as SgNode | null | undefined)?.getRoot === "function";
}

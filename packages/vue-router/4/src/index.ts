import type { SgNode } from "codemod/ast-grep";

import * as api from "./api.ts";
import { apiOf } from "./bindings.ts";
import * as links from "./links.ts";
import * as routers from "./routers.ts";
import { checkMajor } from "./version.ts";
import * as write from "./write.ts";

export type {
  ComponentGuard,
  ComposableCall,
  GlobalGuard,
  ReadyHook,
  RouteGuard,
  RouteRead,
  RouteVia,
  RouterCall,
  RouterMethodKind,
  RouterProperty,
  RouterVia,
} from "./api.ts";
export type { LinkProp, LinkPropName, RouterLink, RouterView } from "./links.ts";
export type { History, HistoryKind, Install, RouteRecord, RouteSource, Router } from "./routers.ts";
export type { RenderLinkOptions } from "./write.ts";
export { COMPONENT_GUARDS, COMPOSABLES, NAVIGATION_METHODS, ROUTE_PROPERTIES, ROUTER_PROPERTIES } from "./api.ts";
export { LINK_PROPS } from "./links.ts";
/** Edits on nodes of .vue blocks this model parsed, and template splices, as Edits on the .vue file. */
export { liftEdits, rewriteEdits, spliceEdits, scriptRoots, sfcOf, type Splice } from "./sfc.ts";
export { HISTORIES, ROUTER_OPTIONS } from "./routers.ts";

export interface VueRouterOptions {
  /**
   * Check that each file's nearest package.json that declares `vue-router`
   * declares 4.x (default `true`). `false` reads and writes anyway, as a
   * migration does before it bumps the dependency.
   */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Vue Router 4 model. Call it inside a step and destructure what you
 * need. It reads routers and histories, route records, guards and hooks,
 * router calls and properties, composables, reads of the current route, and
 * `<RouterLink>`/`<RouterView>` in .vue templates, recognizing Vue Router
 * only through its import bindings, `this.$router`/`this.$route` and
 * `$router`/`$route` in templates; and writes Vue Router 4 code. Each helper
 * first checks the file it is given: the nearest package.json that declares
 * `vue-router` must declare 4.x, unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findRouters, replaceWithCreateRouter } = vueRouter();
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
    /** The Vue Router export an expression or type name refers to (`createRouter`, `RouteRecordRaw`), or null. */
    apiOf: checking(apiOf),
    isRouter: checking(api.isRouter),
    routerVia: checking(api.routerVia),
    isRoute: checking(api.isRoute),
    routeVia: checking(api.routeVia),

    findRouters: checking(routers.findRouters),
    isRouterCreation: checking(routers.isRouterCreation),
    findHistories: checking(routers.findHistories),
    historyOf: checking(routers.historyOf),
    findInstalls: checking(routers.findInstalls),
    findRouteRecords: checking(routers.findRouteRecords),
    routeRecordOf: checking(routers.routeRecordOf),
    isRouteShaped: checking(routers.isRouteShaped),

    findRouterCalls: checking(api.findRouterCalls),
    findRouterProperties: checking(api.findRouterProperties),
    findGlobalGuards: checking(api.findGlobalGuards),
    findHooks: checking(api.findHooks),
    findComponentGuards: checking(api.findComponentGuards),
    findRouteGuards: checking(api.findRouteGuards),
    findRouteReads: checking(api.findRouteReads),
    findComposables: checking(api.findComposables),

    findRouterLinks: checking(links.findRouterLinks),
    findRouterViews: checking(links.findRouterViews),

    importApi: checking(write.importApi),
    buildHistory: checking(write.buildHistory),
    replaceWithCreateRouter: checking(write.replaceWithCreateRouter),
    addOption: checking(write.addOption),
    replaceOption: checking(write.replaceOption),
    replaceWithIsReady: checking(write.replaceWithIsReady),
    replaceWithAddRouteLoop: checking(write.replaceWithAddRouteLoop),
    matchedComponents: checking(write.matchedComponents),
    readRefValue: checking(write.readRefValue),
    renderLinkAs: checking(write.renderLinkAs),
    slotRouterView: checking(write.slotRouterView),
    /** A catch-all path (`/:pathMatch(.*)*`); needs no file. */
    catchAllPath: write.catchAllPath,
  };
}

/** The node whose file a helper reads: its first argument, or that record's `node` (a template element's `sfcNode`). */
function fileNodeOf(argument: unknown): SgNode | null {
  if (isNode(argument)) return argument;
  const record = argument as { node?: unknown; sfcNode?: unknown } | null | undefined;
  if (isNode(record?.node)) return record.node;
  return isNode(record?.sfcNode) ? record.sfcNode : null;
}

function isNode(value: unknown): value is SgNode {
  return typeof (value as SgNode | null | undefined)?.getRoot === "function";
}

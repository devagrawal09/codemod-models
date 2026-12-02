import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiRefs, isApi, resolvePath } from "./bindings.ts";
import * as edits from "./edits.ts";
import * as handlers from "./handlers.ts";
import { findMiddleware } from "./middleware.ts";
import * as routes from "./routes.ts";
import { findServes, findTapIos } from "./serve.ts";
import { checkMajor } from "./version.ts";
import * as ws from "./ws.ts";

export { EXTRACTORS, HTTP_METHODS, MIDDLEWARE } from "./api.ts";
export type { ApiRef } from "./bindings.ts";
export { cargoDependencies, cargoMajor, crateNames, dependencyOn, lockedVersions, manifestOf, parseToml, workspaceManifestOf } from "./cargo.ts";
export type { CargoDependency, ResolvedDependency } from "./cargo.ts";
export type { Change } from "./edits.ts";
export { rustString } from "./edits.ts";
export type { Extractor, ExtractorDerive, ExtractorImpl, Handler } from "./handlers.ts";
export type { Middleware } from "./middleware.ts";
export { formatPath, joinPaths, paramsOf, parsePath, rejectedSegments } from "./paths.ts";
export type { PathParam, PathPart } from "./paths.ts";
export type { Fallback, Layer, Merge, MethodRoute, MethodRouter, Nest, PathArg, Route, Router, TableEntry, WithState } from "./routes.ts";
export type { Serve, TapIo } from "./serve.ts";
export type { CloseFrameUse, MessageUse, Socket, Upgrade } from "./ws.ts";

export interface AxumOptions {
  /** Check that each file's crate depends on Axum 0.8 (Cargo.toml and Cargo.lock) before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The Axum 0.8 model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findRouters, routeTable } = axum();
 * for (const router of findRouters(root)) routeTable(router).map((e) => `${e.methods} ${e.path}`);
 * ```
 *
 * Recognizes Axum through `use` items and paths (`axum::routing::get`), with
 * the crate's Cargo name for it.
 *
 * Each helper throws, naming the file and the crate's declared version, when
 * the file's crate doesn't depend on Axum 0.8, unless `checkVersion` is false.
 */
export function axum(options: AxumOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`axum(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  /** `fn`, checking the file of its first argument (a node, or a record's `node`) first. */
  const checked =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      const first = args[0] as SgNode | { node: SgNode } | null | undefined;
      if (check && first) checkMajor("getRoot" in first ? first : first.node);
      return fn(...args);
    };

  return {
    /** The canonical Axum item a path names (`axum::routing::get`), through `use` items; null for anything else. */
    apiOf: checked(apiOf),
    isApi: checked(isApi),
    /** The full path a name stands for (`["axum", "extract", "Path"]`), or null for a local. */
    resolvePath: checked(resolvePath),
    /** Every path in a subtree naming an Axum item. */
    findApiRefs: checked(findApiRefs),

    /** Routers started in a node: `Router::new()`, `Router` parameters, calls to functions returning one; with the calls made on each. */
    findRouters: checked(routes.findRouters),
    /** The router an expression evaluates to (across modules), or null. */
    routerOf: checked(routes.routerOf),
    /** `.route()` and `.route_service()` calls, with path, captures, methods and handlers. */
    findRoutes: checked(routes.findRoutes),
    /** `.nest()` and `.nest_service()` calls. */
    findNests: checked(routes.findNests),
    findMerges: checked(routes.findMerges),
    /** `.fallback()`, `.fallback_service()` and `.method_not_allowed_fallback()`. */
    findFallbacks: checked(routes.findFallbacks),
    /** `.without_v07_checks()` calls. */
    findWithoutV07Checks: checked(routes.findWithoutV07Checks),
    /** `.layer()` and `.route_layer()` calls on routers. */
    findLayers: checked(routes.findLayers),
    findWithState: checked(routes.findWithState),
    /** The method router an expression builds (`get(a).post(b)`), or null. */
    methodRouterOf: checked(routes.methodRouterOf),
    /** Every route a router serves, through nests, merges and router functions, with full paths. */
    routeTable: checked(routes.routeTable),

    /** The handler an expression passes: its `fn` or closure (across modules) and its extractors. */
    handlerOf: checked(handlers.handlerOf),
    /** A function's or closure's parameters as extractors. */
    extractorsOf: checked(handlers.extractorsOf),
    /** The crate's `impl FromRequestParts`/`FromRequest` blocks and their `Optional` forms. */
    findExtractorImpls: checked(handlers.findExtractorImpls),
    /** Structs deriving `FromRequestParts`/`FromRequest`. */
    findExtractorDerives: checked(handlers.findExtractorDerives),

    /** `middleware::from_fn(...)` and the other middleware constructors. */
    findMiddleware: checked(findMiddleware),
    /** `axum::serve(listener, app)` calls with what is chained on them. */
    findServes: checked(findServes),
    /** `listener.tap_io(..)` calls (`ListenerExt`). */
    findTapIos: checked(findTapIos),

    /** `ws.on_upgrade(callback)` calls. */
    findUpgrades: checked(ws.findUpgrades),
    /** `WebSocket` parameters. */
    findSockets: checked(ws.findSockets),
    /** `Message::Text(..)` and other variants, built or matched. */
    findMessageUses: checked(ws.findMessageUses),
    /** `CloseFrame { code, reason }` expressions. */
    findCloseFrames: checked(ws.findCloseFrames),

    /** Give a route or nest a new path (a string, or a function of its parts). */
    setPath: checked(edits.setPath),
    removeRoute: checked(edits.removeRoute),
    /** Add `.route(path, method(handler))` to a router's chain. */
    addRoute: checked(edits.addRoute),
    /** Add `.layer(layer)` to a router's chain. */
    addLayer: checked(edits.addLayer),
  };
}

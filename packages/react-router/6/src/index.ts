// @codemod-models/react-router-6: React Router 6 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { EntryPointRule, Lookup } from "codemod/semantic";
import type { CommitChange } from "codemod/workflow";
import { apiOf, type Api } from "./apis.ts";
import { fileOf } from "./ast.ts";
import { dataSourceIn, type DataSource } from "./data.ts";
import { addRouteIn, ensureApiIn, removeRouteIn, renameParamIn, renameRoutePathIn, type AddRouteOptions, type RemoveRouteOptions } from "./edits.ts";
import { findLinksIn, linksLookup, linksTo, type Link, type Via } from "./links.ts";
import { descendants, paramUsesIn, type ParamUse } from "./params.ts";
import { bestMatch } from "./paths.ts";
import { appReader, routeOfIn, type App, type Route, type Skipped } from "./routes.ts";
import type { ApiKind, Version } from "./version.ts";

export type { AddRouteOptions, Api, ApiKind, App, DataSource, Link, ParamUse, RemoveRouteOptions, Route, Skipped, Version, Via };

export interface ReactRouterOptions {
  /**
   * Check that each file's nearest package.json declares React Router 6 and
   * throw when it doesn't. Default true; false reads the file as 6 anyway.
   */
  checkVersion?: boolean;
}

/** A route and the routes nested in it. */
export interface RouteTreeNode {
  route: Route;
  children: RouteTreeNode[];
}

/** What React Router reads from a `lazy` route module. */
const LAZY_MODULE_EXPORTS = ["loader", "action", "Component", "default", "element", "ErrorBoundary", "errorElement", "handle", "shouldRevalidate"];

/**
 * React Router 6's view of the target, for the step it is called in. Every
 * helper takes a node and works on the app (the nearest package declaring
 * react-router-dom or react-router) that node's file is in, and throws when
 * that package declares another major, unless `{ checkVersion: false }`.
 * Use a new instance in the next step to read committed changes.
 */
export function reactRouter(options: ReactRouterOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`reactRouter: unknown option ${key}`);
  const readApp = appReader(options.checkVersion !== false);
  const app = (node: SgNode | string): App => readApp(typeof node === "string" ? node : fileOf(node));
  const appOfRoute = (route: Route): App => app(route.file ?? route.node);

  return {
    /** The app `node`'s file belongs to: its directory, version, routes, and declarations it couldn't read. */
    appOf: app,
    /** The React Router package and version `node`'s file declares. */
    versionOf: (node: SgNode | string): Version => app(node).version,

    // ── Routes ──
    /** Every route of `node`'s app, parents before children. */
    routes: (node: SgNode | string): Route[] => app(node).routes,
    /** The routes declared in `node`'s subtree: route objects and `<Route>`s. */
    findRoutes: (node: SgNode): Route[] =>
      app(node).routes.filter((r) => fileOf(r.node) === fileOf(node) && node.range().start.index <= r.node.range().start.index && r.node.range().end.index <= node.range().end.index),
    /** The route `node` is or belongs to: a declaration, or code in a route's loader, action, component or `lazy` module. */
    routeOf: (node: SgNode): Route | null => {
      const a = app(node);
      return a.routes.find((r) => r.node.key() === node.key()) ?? routeOfIn(a, node);
    },
    /** The route with this id (an object's or element's `id`, else `<file>:<position>`). */
    routeById: (node: SgNode | string, id: string): Route | null => app(node).routes.find((r) => r.id === id) ?? null,
    /** The route a URL reaches, as React Router ranks matches. */
    routeForUrl: (node: SgNode | string, url: string): Route | null => bestMatch(app(node).routes.filter((r) => !r.layout), url)?.route ?? null,
    /** The routes nested in `route`, at any depth. */
    descendantsOf: (route: Route): Route[] => descendants(appOfRoute(route), route),
    parentOf: (route: Route): Route | null => appOfRoute(route).routes.find((r) => r.id === route.parentId) ?? null,
    /** The route tree of `node`'s app. */
    routeTree: (node: SgNode | string): RouteTreeNode[] => {
      const routes = app(node).routes;
      const build = (parentId: string | null): RouteTreeNode[] => routes.filter((r) => r.parentId === parentId).map((route) => ({ route, children: build(route.id) }));
      return build(null);
    },
    /** Whether `node` is a `lazy` route's module (its root). */
    isRouteModule: (node: SgNode): boolean => app(node).routes.some((r) => r.moduleNode?.key() === node.key()),
    /**
     * Entry-point rules for `entryPoints()`: the exports of `lazy` route
     * modules that React Router reads (loader, action, Component...).
     */
    entryPointRules: (node: SgNode | string): EntryPointRule[] => {
      const files = [...new Set(app(node).routes.map((r) => r.moduleNode && r.file).filter((f): f is string => !!f))];
      return files.map((file) => ({ files: file, exports: LAZY_MODULE_EXPORTS, kind: "react-router-route" }));
    },

    // ── Links ──
    /** Every navigation in `node`'s subtree: `<Link to>`, `<Form action>`, `navigate()`, `redirect()`, `generatePath()`, ... with the route each reaches. */
    findLinks: (node: SgNode): Link[] => findLinksIn(app(node), node),
    /** The links anywhere in the app that reach `route`. */
    linksTo: (route: Route): Link[] => linksTo(appOfRoute(route), route),
    /** Route declaration → the elements and calls that link to it, for `crawl()` and `join()`. */
    links: (node: SgNode | string): Lookup<SgNode, SgNode, { via: Via; to: string | null }> => linksLookup(app(node)),

    // ── Params and data ──
    /** Reads of `route`'s URL params in its code and its descendants': `params.id`, `useParams()`. */
    findParamUses: (route: Route): ParamUse[] => paramUsesIn(appOfRoute(route), route),
    /** The loader or action behind `useLoaderData()`, `useActionData()` or `useRouteLoaderData(id)`. */
    dataSourceOf: (node: SgNode): DataSource | null => dataSourceIn(app(node), node),
    /** The React Router export an identifier, JSX tag or member expression refers to (`Link`, `useNavigate`), through its import. */
    apiOf: (node: SgNode | null): Api | null => apiOf(node),

    // ── Edits ──
    /** Change a route's full path and rewrite every link and `generatePath()` pattern that reached it or below. */
    renameRoutePath: (route: Route, newPath: string): CommitChange[] => renameRoutePathIn(appOfRoute(route), route, newPath),
    canRenameRoutePath: (route: Route, newPath: string): boolean => attempt(() => renameRoutePathIn(appOfRoute(route), route, newPath)),
    /** Rename a URL param where it's declared and wherever the route and its descendants read it. */
    renameParam: (route: Route, from: string, to: string): CommitChange[] => renameParamIn(appOfRoute(route), route, from, to),
    canRenameParam: (route: Route, from: string, to: string): boolean => attempt(() => renameParamIn(appOfRoute(route), route, from, to)),
    /** Add a route where `node`'s app declares routes. */
    addRoute: (node: SgNode | string, options: AddRouteOptions): CommitChange[] => addRouteIn(app(node), options),
    canAddRoute: (node: SgNode | string, options: AddRouteOptions): boolean => attempt(() => addRouteIn(app(node), options)),
    /** Remove a route and its descendants; throws while links still reach them unless `{ keepLinks: true }`. */
    removeRoute: (route: Route, options?: RemoveRouteOptions): CommitChange[] => removeRouteIn(appOfRoute(route), route, options),
    canRemoveRoute: (route: Route, options?: RemoveRouteOptions): boolean => attempt(() => removeRouteIn(appOfRoute(route), route, options)),
    /** Import a React Router API into `node`'s file from `react-router-dom`. */
    ensureApi: (node: SgNode, name: string, kind: ApiKind = "components") => {
      app(node);
      return ensureApiIn(node, name, kind);
    },
  };
}

function attempt(f: () => unknown): boolean {
  try {
    f();
    return true;
  } catch {
    return false;
  }
}

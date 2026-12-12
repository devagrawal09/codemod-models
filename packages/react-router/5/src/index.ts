// @codemod-models/react-router-5: React Router 5 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { apiOf, findImportsIn, findOpaqueBindingsIn, type Api, type Import, type OpaqueBinding } from "./apis.ts";
import { fileOf } from "./ast.ts";
import { propsParamOf, routeComponentOf, type RouteComponent } from "./components.ts";
import { ensureApiIn, removeRouteIn, renameRoutePathIn, type RemoveRouteOptions } from "./edits.ts";
import { findApiUsesIn, findHistoryIn, type ApiUse, type HistoryBinding, type HistoryUse } from "./history.ts";
import { allLinks, findLinksIn, routesForUrl, type Link, type Via } from "./links.ts";
import { isSimplePath, matchesUrl, pathFeatures, patternParams, patternsOverlap, type MatchOptions, type PathFeature } from "./paths.ts";
import { readApp, readFile, routeAt, type App, type FileRoutes, type Redirect, type RenderKind, type Route, type Skipped, type Switch } from "./routes.ts";
import { detectVersion, findVersions, type ApiKind, type Version } from "./version.ts";

export type {
  Api,
  ApiKind,
  ApiUse,
  App,
  FileRoutes,
  HistoryBinding,
  HistoryUse,
  Import,
  Link,
  MatchOptions,
  OpaqueBinding,
  PathFeature,
  Redirect,
  RemoveRouteOptions,
  RenderKind,
  Route,
  RouteComponent,
  Skipped,
  Switch,
  Version,
  Via,
};
export { isSimplePath, matchesUrl, pathFeatures, patternParams, patternsOverlap };

export interface ReactRouterOptions {
  /**
   * Check that each file's nearest package.json declares React Router 5 and
   * throw when it doesn't. Default true; false reads the file as 5 anyway.
   */
  checkVersion?: boolean;
}

/**
 * React Router 5's view of the target, for the step it is called in. Every
 * helper takes a node and works on the app (the nearest package declaring
 * react-router-dom or react-router) that node's file is in, and throws when
 * that package declares another major, unless `{ checkVersion: false }`.
 *
 * The `find*` helpers read `node`'s own tree, so edits built from what they
 * return apply to it. The app-wide helpers (`routes`, `links`, ...) read
 * every file of the app.
 */
export function reactRouter(options: ReactRouterOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`reactRouter: unknown option ${key}`);
  const check = options.checkVersion !== false;
  // AST handles belong to this model instance (one analysis), not the module.
  const apps = new Map<string, App>();
  const links = new WeakMap<App, Link[]>();
  const versionOf = (node: SgNode | string): Version => detectVersion(typeof node === "string" ? node : fileOf(node), check);
  const app = (node: SgNode | string): App => {
    const version = versionOf(node);
    let current = apps.get(version.dir);
    if (!current) apps.set(version.dir, (current = readApp(version)));
    return current;
  };
  const linksOf = (current: App): Link[] => {
    let found = links.get(current);
    if (!found) links.set(current, (found = allLinks(current)));
    return found;
  };
  const appOfRoute = (route: Route): App => app(route.file);
  const inFile = (node: SgNode): FileRoutes => {
    versionOf(node);
    return readFile(node);
  };
  const inside = (node: SgNode) => (n: { node: SgNode }) => node.range().start.index <= n.node.range().start.index && n.node.range().end.index <= node.range().end.index;

  return {
    /** The app `node`'s file belongs to: its directory, version, routes, redirects, switches, and declarations it couldn't read. */
    appOf: app,
    /** The React Router package and version `node`'s file declares. */
    versionOf,
    /** The packages in the target on React Router 5 (every package declaring React Router, with `checkVersion: false`). */
    findApps: (): Version[] => findVersions(check),

    // ── Imports ──
    /** The named imports of `react-router`, `react-router-dom` and `react-router-native` in `node`'s file. */
    findImports: (node: SgNode): Import[] => (versionOf(node), findImportsIn(node)),
    /** Namespace and default imports, `require()`s and re-exports of those modules, which the model can't follow by name. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (versionOf(node), findOpaqueBindingsIn(node)),
    /** The React Router export an identifier, JSX tag or member expression refers to (`Switch`, `useHistory`), through its import. */
    apiOf: (node: SgNode | null): Api | null => apiOf(node),
    /** Every reference to a React Router export in `node`'s subtree. */
    findApiUses: (node: SgNode): ApiUse[] => (versionOf(node), findApiUsesIn(node)),

    // ── Routes ──
    /** Every `<Route>` of the app. */
    routes: (node: SgNode | string): Route[] => app(node).routes,
    /** Every `<Redirect>` of the app. */
    redirects: (node: SgNode | string): Redirect[] => app(node).redirects,
    /** Every `<Switch>` of the app. */
    switches: (node: SgNode | string): Switch[] => app(node).switches,
    /** The `<Route>`s in `node`'s subtree. */
    findRoutes: (node: SgNode): Route[] => inFile(node).routes.filter(inside(node)),
    /** The `<Redirect>`s in `node`'s subtree. */
    findRedirects: (node: SgNode): Redirect[] => inFile(node).redirects.filter(inside(node)),
    /** The `<Switch>`es in `node`'s subtree, outer ones first. */
    findSwitches: (node: SgNode): Switch[] => inFile(node).switches.filter(inside(node)),
    /** The innermost `<Route>` whose element holds `node`. */
    routeOf: (node: SgNode): Route | null => routeAt(app(node), node),
    routeById: (node: SgNode | string, id: string): Route | null => app(node).routes.find((r) => r.id === id) ?? null,
    parentOf: (route: Route): Route | null => appOfRoute(route).routes.find((r) => r.id === route.parentId) ?? null,
    /** The routes a URL renders: path matches, first match in its `<Switch>`, and its parent route renders. */
    routesForUrl: (node: SgNode | string, url: string): Route[] => routesForUrl(app(node), url),
    /** What `component={X}` names, and whether it can read the route props. */
    componentOf: (route: Route): RouteComponent | null => routeComponentOf(route),
    /** A function route component's props parameter. */
    propsParamOf: (component: RouteComponent): SgNode | null => propsParamOf(component),

    // ── Navigation ──
    /** `useHistory()` calls in `node`'s subtree, with every read of the history object. */
    findHistory: (node: SgNode): HistoryBinding[] => (versionOf(node), findHistoryIn(node)),
    /** `<Link>`, `<NavLink>`, `<Redirect>` and `history.push/replace` in `node`'s subtree, with the routes each URL renders. */
    findLinks: (node: SgNode): Link[] => findLinksIn(app(node), node),
    /** Every link in the app. */
    links: (node: SgNode | string): Link[] => [...linksOf(app(node))],
    /** The links anywhere in the app whose URL renders `route`. */
    linksTo: (route: Route): Link[] => linksOf(appOfRoute(route)).filter((l) => l.routeIds.includes(route.id)),

    // ── Edits ──
    /** Change a route's path and rewrite every link that names it, keeping their param values. */
    renameRoutePath: (route: Route, newPath: string): CommitChange[] => renameRoutePathIn(appOfRoute(route), route, newPath),
    canRenameRoutePath: (route: Route, newPath: string): boolean => attempt(() => renameRoutePathIn(appOfRoute(route), route, newPath)),
    /** Remove a `<Route>`; throws while links name it unless `{ keepLinks: true }`. */
    removeRoute: (route: Route, options?: RemoveRouteOptions): CommitChange[] => removeRouteIn(appOfRoute(route), route, options),
    canRemoveRoute: (route: Route, options?: RemoveRouteOptions): boolean => attempt(() => removeRouteIn(appOfRoute(route), route, options)),
    /** Import a React Router API into `node`'s file from `react-router-dom`. */
    ensureApi: (node: SgNode, name: string, kind: ApiKind = "components") => {
      versionOf(node);
      return ensureApiIn(node, name, kind);
    },
  };
}

export type ReactRouter5 = ReturnType<typeof reactRouter>;

function attempt(f: () => unknown): boolean {
  try {
    f();
    return true;
  } catch {
    return false;
  }
}

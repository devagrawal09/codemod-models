// Edit helpers: each returns CommitChange[] and never commits. Strict: when a
// change can't be made safely, they throw naming the file, line and why.

import { type SgNode } from "codemod/ast-grep";
import { ensureImport, remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { urlLiteral, urlText, where } from "./ast.ts";
import { allLinks } from "./links.ts";
import { isSimplePath, patternParams, splitPath } from "./paths.ts";
import type { App, Route } from "./routes.ts";
import { MODULES_FOR, type ApiKind } from "./version.ts";

function fail(at: SgNode, why: string): never {
  throw new Error(`${where(at)}: ${why}`);
}

/** Links that reach `route` with a URL as long as its pattern: they name the route itself, not something below it. */
function linksNaming(app: App, route: Route) {
  const length = splitPath(route.path ?? "").length;
  return allLinks(app).filter((l) => {
    if (!l.routeIds.includes(route.id) || !l.toNode) return false;
    const url = urlText(l.toNode);
    return !!url && splitPath(url.text.split(/[?#]/)[0]).length === length;
  });
}

/** Links that reach `route` with a longer URL (only for a route without `exact`). */
function linksBelow(app: App, route: Route) {
  const length = splitPath(route.path ?? "").length;
  return allLinks(app).filter((l) => {
    if (!l.routeIds.includes(route.id) || !l.toNode) return false;
    const url = urlText(l.toNode);
    return !!url && splitPath(url.text.split(/[?#]/)[0]).length > length;
  });
}

/**
 * Change a route's `path` and rewrite every link whose URL names that route
 * (`<Link to>`, `<NavLink to>`, `<Redirect to>`, `history.push/replace`),
 * keeping the values links put in its params. Throws for a path that isn't
 * a string literal of static segments and `:params`, for a new path that
 * drops or adds a param, and while links reach below a non-exact route (v5
 * nests by absolute paths, so the routes under it need renaming too).
 */
export function renameRoutePathIn(app: App, route: Route, newPath: string): CommitChange[] {
  if (route.path === null || !route.pathNode) fail(route.node, "the route has no string path to rename");
  if (!isSimplePath(route.path)) fail(route.node, `${route.path} has optional params, wildcards or a regexp; the model can't rewrite links to it`);
  if (!isSimplePath(newPath)) fail(route.node, `${newPath} isn't an absolute path of static segments and :params`);
  const oldParams = patternParams(route.path);
  const newParams = patternParams(newPath);
  if (oldParams.length !== newParams.length || oldParams.some((p) => !newParams.includes(p)))
    fail(route.node, `${newPath} has params ${newParams.join(", ") || "(none)"}, not ${oldParams.join(", ") || "(none)"}`);
  if (newPath === route.path) return [];
  const below = linksBelow(app, route);
  if (below.length) fail(below[0].node, `this link reaches below ${route.path}; rename the routes under it first or together`);
  const changes: CommitChange[] = [replace(route.pathNode, urlLiteral(route.pathNode, newPath, []))];
  const oldSegments = splitPath(route.path);
  const newSegments = splitPath(newPath);
  for (const link of linksNaming(app, route)) {
    const url = urlText(link.toNode)!;
    const [pathname, ...rest] = url.text.split(/(?=[?#])/);
    const values = new Map<string, string>();
    splitPath(pathname).forEach((segment, i) => {
      if (oldSegments[i]?.startsWith(":")) values.set(oldSegments[i].slice(1), segment);
    });
    const rebuilt = "/" + newSegments.map((s) => (s.startsWith(":") ? values.get(s.slice(1))! : s)).join("/") + (pathname.endsWith("/") && pathname !== "/" ? "/" : "") + rest.join("");
    if (rebuilt !== url.text) changes.push(replace(link.toNode!, urlLiteral(link.toNode!, rebuilt, url.parts)));
  }
  return changes;
}

export interface RemoveRouteOptions {
  /** Remove it even while links name it. */
  keepLinks?: boolean;
}

/** Remove a `<Route>` element; throws while links name it unless `{ keepLinks: true }`. */
export function removeRouteIn(app: App, route: Route, options: RemoveRouteOptions = {}): CommitChange[] {
  if (!options.keepLinks) {
    const named = linksNaming(app, route);
    if (named.length) fail(named[0].node, `this link still reaches ${route.path ?? route.id}; pass { keepLinks: true } to remove the route anyway`);
  }
  return [remove(route.node)];
}

/** Import a React Router API into `node`'s file from `react-router-dom`; the local name and the edit (null when it's imported already). */
export function ensureApiIn(node: SgNode, name: string, kind: ApiKind = "components") {
  return ensureImport(node, { from: MODULES_FOR[kind], name });
}

// Every place code navigates to a URL, and the routes that URL renders.

import type { SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { apiOf, mentionsRouterModule } from "./apis.ts";
import { attributeValue, jsxAttribute, openingTag, property, rootOf, unwrap, urlText } from "./ast.ts";
import { findHistoryIn } from "./history.ts";
import { isSimplePath, splitPath } from "./paths.ts";
import type { App, Route } from "./routes.ts";

/** How a link names its target. */
export type Via = "Link" | "NavLink" | "Redirect" | "history.push" | "history.replace";

export interface Link {
  /** The element (`<Link>`) or call (`history.push(...)`). */
  node: SgNode;
  via: Via;
  /** The expression holding the URL: a string, a template, or `to={{ pathname }}`'s value. */
  toNode: SgNode | null;
  /** The URL as written, a template's substitutions as `${...}`; null when it isn't a string or template. */
  to: string | null;
  /** A URL without a leading slash: v5 resolves it against the current location, which the model doesn't know. */
  relative: boolean;
  /** The routes this URL renders (`routesForUrl`), by id; empty when the URL isn't known. */
  routeIds: string[];
}

/** The links in `node`'s subtree. */
export function findLinksIn(app: App, node: SgNode): Link[] {
  const out: Link[] = [];
  const add = (n: SgNode, via: Via, toNode: SgNode | null) => {
    const url = urlText(toNode);
    const to = url ? url.text.replace(/\u0000(\d+)\u0001/g, (_m, i) => `\${${url.parts[Number(i)]}}`) : null;
    const relative = !!url && !url.text.startsWith("/");
    out.push({ node: n, via, toNode, to, relative, routeIds: url && !relative ? routesForUrl(app, url.text).map((r) => r.id) : [] });
  };
  for (const element of node.findAll({ rule: { any: [{ kind: "jsx_self_closing_element" }, { kind: "jsx_element" }] } })) {
    const api = apiOf(openingTag(element)?.field("name") ?? null);
    if (api && (api.name === "Link" || api.name === "NavLink" || api.name === "Redirect"))
      add(element, api.name, urlNode(attributeValue(jsxAttribute(element, "to"))));
  }
  for (const binding of findHistoryIn(node)) {
    for (const use of binding.uses) {
      if (use.callNode && (use.method === "push" || use.method === "replace")) add(use.callNode, `history.${use.method}`, urlNode(use.args[0] ?? null));
    }
  }
  return out;
}

/** Every link in the app. */
export function allLinks(app: App): Link[] {
  const prefix = app.dir === "." ? "" : `${app.dir}/`;
  const out: Link[] = [];
  for (const path of files.list(`${prefix}**/*.{tsx,ts,jsx,js}`)) {
    if (path.includes("node_modules/") || /\.d\.[mc]?ts$/.test(path)) continue;
    if (!mentionsRouterModule(files.read(path))) continue;
    out.push(...findLinksIn(app, rootOf(path)));
  }
  return out;
}

/** `to={{ pathname: "/x", search }}`: the pathname; anything else as is. */
function urlNode(node: SgNode | null): SgNode | null {
  const value = unwrap(node);
  if (value?.kind() === "object") return property(value, "pathname");
  return value;
}

/**
 * Whether a URL (with `\0n\u0001` holes for unknown parts) can reach a route
 * pattern as React Router 5 matches it. A hole matches any one segment.
 */
function reaches(path: string, url: string, exact: boolean): boolean | null {
  if (!isSimplePath(path)) return null;
  const pattern = splitPath(path);
  const segments = splitPath(url.split(/[?#]/)[0]);
  if (segments.length < pattern.length) return false;
  if (exact && segments.length !== pattern.length) return false;
  return pattern.every((p, i) => p.startsWith(":") || segments[i].includes("\u0000") || p.toLowerCase() === segments[i].toLowerCase());
}

/**
 * The routes a URL renders: a route renders when its path matches, it is
 * the first match among its `<Switch>`'s children, and the route it is
 * nested in renders too. Routes whose path the model can't match count as
 * not rendering.
 */
export function routesForUrl(app: App, url: string): Route[] {
  const matches = (path: string | null, paths: string[] | null, exact: boolean | null) => {
    if (path === null && paths === null) return true;
    const all = paths ?? [path!];
    return all.some((p) => reaches(p, url, exact === true) === true);
  };
  const rendered = new Set<string>();
  const byId = new Map(app.routes.map((r) => [r.id, r]));
  const firstInSwitch = new Map<string, string | null>();
  for (const sw of app.switches) {
    const first = sw.entries.find((e) =>
      e.kind === "route" ? !e.dynamicPath && matches(e.path, e.paths, e.exact) : e.from === null ? !e.fromNode : matches(e.from, null, e.exact),
    );
    firstInSwitch.set(sw.id, first?.id ?? null);
  }
  const renders = (route: Route, depth = 0): boolean => {
    if (depth > 50) return false;
    if (route.dynamicPath || !matches(route.path, route.paths, route.exact)) return false;
    if (route.switchId && firstInSwitch.get(route.switchId) !== route.id) return false;
    const parent = route.parentId ? byId.get(route.parentId) : null;
    if (parent && !renders(parent, depth + 1)) return false;
    const sw = route.switchId ? app.switches.find((s) => s.id === route.switchId) : null;
    if (sw?.parentId) {
      const swParent = byId.get(sw.parentId);
      if (swParent && !renders(swParent, depth + 1)) return false;
    }
    return true;
  };
  for (const route of app.routes) if (renders(route)) rendered.add(route.id);
  return app.routes.filter((r) => rendered.has(r.id));
}

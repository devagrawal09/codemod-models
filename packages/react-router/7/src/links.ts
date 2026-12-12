// Every place code names a URL or route pattern React Router navigates to,
// and the route each one reaches.

import type { SgNode } from "codemod/ast-grep";
import { lookup, symbols, type Lookup } from "codemod/semantic";
import { files } from "codemod/files";
import { apiOf, calleeApi, mentionsRouterModule } from "./apis.ts";
import { attributeValue, jsxAttribute, property, rootOf, unwrap, urlText } from "./ast.ts";
import { bestMatch, splitPath } from "./paths.ts";
import { routeOfIn, type App, type Route } from "./routes.ts";

/** How a link names its target. */
export type Via =
  | "Link"
  | "NavLink"
  | "Navigate"
  | "Form"
  | "fetcher.Form"
  | "navigate"
  | "redirect"
  | "redirectDocument"
  | "replace"
  | "submit"
  | "fetcher.load"
  | "fetcher.submit"
  | "href"
  | "generatePath"
  | "matchPath"
  | "useMatch";

/** Vias that take a route pattern (`/users/:id`), not a URL. */
const PATTERN_VIAS = new Set<Via>(["href", "generatePath", "matchPath", "useMatch"]);

export interface Link {
  /** The element (`<Link>`, `<Form>`) or call (`navigate(...)`, `redirect(...)`, `href(...)`). */
  node: SgNode;
  via: Via;
  /** The expression holding the URL or pattern: a string, a template, or `to={{ pathname }}`'s value. */
  toNode: SgNode | null;
  /** The URL or pattern as written, a template's substitutions as `${...}`; null when it isn't a string or template. */
  to: string | null;
  /** Whether `to` is a route pattern (`href`, `generatePath`, `matchPath`, `useMatch`) rather than a URL. */
  pattern: boolean;
  /** A URL without a leading slash, resolved against the route the link is in. */
  relative: boolean;
  /** The route it reaches, as React Router ranks matches; null when none matches or the URL isn't known. */
  routeId: string | null;
  routeNode: SgNode | null;
  /** Param values by name, as source text (`42`, `${user.id}`); for patterns, the params object's entries. */
  params: Record<string, string>;
}

const HOOKS: Record<string, string> = { useNavigate: "navigate", useSubmit: "submit", useFetcher: "fetcher" };

/** The links in `node`'s subtree. */
export function findLinksIn(app: App, node: SgNode): Link[] {
  const out: Link[] = [];
  const add = (link: Omit<Link, "routeId" | "routeNode" | "params" | "relative" | "to" | "pattern">) => out.push(resolve(app, link));
  for (const element of node.findAll({ rule: { any: [{ kind: "jsx_self_closing_element" }, { kind: "jsx_opening_element" }] } })) {
    const name = element.field("name");
    const api = apiOf(name);
    const owner = element.kind() === "jsx_opening_element" ? element.parent()! : element;
    if (api && (api.name === "Link" || api.name === "NavLink" || api.name === "Navigate")) {
      add({ node: owner, via: api.name, toNode: urlNode(attributeValue(jsxAttribute(owner, "to"))) });
    } else if (api?.name === "Form") {
      add({ node: owner, via: "Form", toNode: attributeValue(jsxAttribute(owner, "action")) });
    } else if (name?.kind() === "member_expression" && name.field("property")?.text() === "Form" && hookOf(name.field("object")) === "useFetcher") {
      add({ node: owner, via: "fetcher.Form", toNode: attributeValue(jsxAttribute(owner, "action")) });
    }
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const args = call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
    const api = calleeApi(call);
    if (api && ["redirect", "redirectDocument", "replace"].includes(api.name)) {
      add({ node: call, via: api.name as Via, toNode: args[0] ?? null });
      continue;
    }
    if (api && ["href", "generatePath", "matchPath", "useMatch"].includes(api.name)) {
      const first = unwrap(args[0] ?? null);
      const toNode = first?.kind() === "object" ? property(first, "path") : first;
      add({ node: call, via: api.name as Via, toNode });
      continue;
    }
    const fn = call.field("function");
    if (fn?.kind() === "identifier") {
      const hook = hookOf(fn);
      if (hook === "useNavigate" && args[0] && unwrap(args[0])?.kind() !== "number" && unwrap(args[0])?.kind() !== "unary_expression")
        add({ node: call, via: "navigate", toNode: urlNode(args[0]) });
      else if (hook === "useSubmit") add({ node: call, via: "submit", toNode: optionAction(args[1]) });
    } else if (fn?.kind() === "member_expression" && hookOf(fn.field("object")) === "useFetcher") {
      const method = fn.field("property")?.text();
      if (method === "load") add({ node: call, via: "fetcher.load", toNode: args[0] ?? null });
      else if (method === "submit") add({ node: call, via: "fetcher.submit", toNode: optionAction(args[1]) });
    }
  }
  return out;
}

function optionAction(options: SgNode | undefined): SgNode | null {
  const object = unwrap(options ?? null);
  return object?.kind() === "object" ? property(object, "action") : null;
}

/** `to={{ pathname: "/x", search }}`: the pathname; anything else as is. */
function urlNode(node: SgNode | null): SgNode | null {
  const value = unwrap(node);
  if (value?.kind() === "object") return property(value, "pathname");
  return value;
}

/** The React Router hook whose result a variable holds (`const navigate = useNavigate()`), or null. */
function hookOf(identifier: SgNode | null): string | null {
  if (!identifier || identifier.kind() !== "identifier") return null;
  const def = symbols("tsx").definition.get(identifier)?.[0]?.node;
  if (!def) return null;
  const declarator = def.kind() === "variable_declarator" ? def : def.parent()?.kind() === "variable_declarator" ? def.parent() : null;
  const value = unwrap(declarator?.field("value") ?? null);
  if (value?.kind() !== "call_expression") return null;
  const api = calleeApi(value);
  return api && api.name in HOOKS ? api.name : null;
}

function resolve(app: App, partial: Omit<Link, "routeId" | "routeNode" | "params" | "relative" | "to" | "pattern">): Link {
  const pattern = PATTERN_VIAS.has(partial.via);
  const url = urlText(unwrap(partial.toNode));
  const shown = url ? url.text.replace(/\u0000(\d+)\u0001/g, (_m, i) => `\${${url.parts[Number(i)]}}`) : null;
  const link: Link = { ...partial, to: shown, pattern, relative: false, routeId: null, routeNode: null, params: {} };
  if (!url) {
    if (!partial.toNode && (partial.via === "Form" || partial.via === "fetcher.Form" || partial.via === "submit" || partial.via === "fetcher.submit")) {
      // No action: the form posts to the route it is rendered in.
      const route = routeOfIn(app, partial.node);
      if (route) Object.assign(link, { relative: true, routeId: route.id, routeNode: route.node });
    }
    return link;
  }
  const targets = app.routes.filter((r) => !r.layout || r.source === "root");
  if (pattern) {
    const route = app.routes.find((r) => !r.layout && r.fullPath === normalizePattern(url.text));
    if (route) Object.assign(link, { routeId: route.id, routeNode: route.node, params: patternParamsOf(partial.node) });
    return link;
  }
  let absolute = url.text;
  if (!absolute.startsWith("/")) {
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(absolute)) return link; // another origin
    link.relative = true;
    const from = routeOfIn(app, partial.node);
    if (!from) return link;
    absolute = resolveRelative(from, absolute);
  }
  const match = bestMatch(targets, absolute);
  if (match) {
    link.routeId = match.route.id;
    link.routeNode = match.route.node;
    link.params = Object.fromEntries(
      Object.entries(match.params).map(([k, v]) => [k, v.replace(/\u0000(\d+)\u0001/g, (_m, i) => `\${${url.parts[Number(i)]}}`)]),
    );
  }
  return link;
}

function normalizePattern(text: string): string {
  return "/" + splitPath(text.split(/[?#]/)[0]).join("/");
}

/** A relative URL resolved against a route's pattern, as route-relative links resolve (`..` drops one segment). */
export function resolveRelative(from: Route, relative: string): string {
  const [path, ...rest] = relative.split(/(?=[?#])/);
  const segments = splitPath(from.fullPath);
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") segments.pop();
    else segments.push(part);
  }
  return "/" + segments.join("/") + rest.join("");
}

function patternParamsOf(call: SgNode): Record<string, string> {
  const args = call.field("arguments")?.children().filter((c) => c.isNamed()) ?? [];
  const object = unwrap(args[1] ?? null);
  if (object?.kind() !== "object") return {};
  const out: Record<string, string> = {};
  for (const entry of object.children()) {
    if (entry.kind() === "pair") out[entry.field("key")!.text().replace(/^["']|["']$/g, "")] = entry.field("value")!.text();
    else if (entry.kind() === "shorthand_property_identifier") out[entry.text()] = entry.text();
  }
  return out;
}

const MAYBE_LINK = /\b(Link|NavLink|Navigate|Form|useNavigate|useSubmit|useFetcher|redirect|redirectDocument|replace|href|generatePath|matchPath|useMatch)\b/;

interface LinkIndex {
  all: Link[];
  byRoute: Map<string, Link[]>;
}

// The index belongs to this app snapshot, not to the module or a path.
const linkIndex = Symbol("linkIndex");
type IndexedApp = App & { [linkIndex]?: LinkIndex };

function indexLinks(app: IndexedApp): LinkIndex {
  if (app[linkIndex]) return app[linkIndex];
  const all = scanLinks(app);
  const byRoute = new Map<string, Link[]>();
  for (const link of all) {
    if (link.routeId === null) continue;
    const incoming = byRoute.get(link.routeId);
    if (incoming) incoming.push(link);
    else byRoute.set(link.routeId, [link]);
  }
  const index = { all, byRoute };
  Object.defineProperty(app, linkIndex, { value: index });
  return index;
}

/** Every link in the app. */
export function allLinks(app: App): Link[] {
  return indexLinks(app).all;
}

function scanLinks(app: App): Link[] {
  const links: Link[] = [];
  const prefix = app.dir === "." ? "" : `${app.dir}/`;
  for (const file of files.list(`${prefix}**/*.{tsx,ts,jsx,js,mts,mjs}`)) {
    if (file.includes("node_modules/") || file.endsWith(".d.ts")) continue;
    const text = files.read(file);
    if (!MAYBE_LINK.test(text) || !mentionsRouterModule(text)) continue;
    links.push(...findLinksIn(app, rootOf(file, text)));
  }
  return links;
}

/** Route declaration → the links that reach it, as a lookup. */
export function linksLookup(app: App): Lookup<SgNode, SgNode, { via: Via; to: string | null }> {
  const edges: [SgNode, SgNode, { via: Via; to: string | null }][] = [];
  for (const link of allLinks(app)) if (link.routeNode) edges.push([link.routeNode, link.node, { via: link.via, to: link.to }]);
  return lookup(edges);
}

export function linksTo(app: App, route: Route): Link[] {
  return [...(indexLinks(app).byRoute.get(route.id) ?? [])];
}

// Edit helpers: each returns CommitChange[] and never commits. Strict: when a
// change can't be made safely, they throw naming the file, line and why.

import { type SgNode } from "codemod/ast-grep";
import { code, ensureImport, insertAfter, remove, replace } from "codemod/ast-edit";
import { deleteFile } from "codemod/files";
import { files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { calleeApi } from "./apis.ts";
import { fileOf, jsxChildren, property, stringValue, unwrap, urlLiteral, urlText, where } from "./ast.ts";
import { allLinks, resolveRelative } from "./links.ts";
import { descendants, paramUsesIn } from "./params.ts";
import { joinPaths, patternParams, renameParamIn as renamePatternParam, rewriteUrl, splitPath } from "./paths.ts";
import { routeOfIn, type App, type Route } from "./routes.ts";
import { MODULES_FOR, type ApiKind } from "./version.ts";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function fail(at: SgNode | string, why: string): never {
  throw new Error(`reactRouter: ${typeof at === "string" ? at : where(at)}: ${why}`);
}

function routeWhere(route: Route): string {
  return where(route.node);
}

// ── Import of a React Router API, from the module that exports its kind ────

/** `ensureImport` for a React Router API, from the module that exports its kind. */
export function ensureApiIn(node: SgNode, name: string, kind: ApiKind = "components") {
  return ensureImport(node, { from: MODULES_FOR[kind], name });
}

// ── renameRoutePath ────────────────────────────────────────────────────────

/**
 * Change a route's URL pattern to `newPath` (a full path, `/members/:id`):
 * its path string, and every link, redirect and `generatePath()` pattern
 * that pointed at it or below it.
 */
export function renameRoutePathIn(app: App, route: Route, newPath: string): CommitChange[] {
  const target = "/" + splitPath(newPath).join("/");
  if (route.index || route.layout) fail(routeWhere(route), `${route.id} has no path of its own (it is ${route.index ? "an index" : "a layout"} route); rename its parent instead`);
  const oldPath = route.fullPath;
  if (target === oldPath) return [];
  const moved = [route, ...descendants(app, route)];
  const newFull = new Map(moved.map((r) => [r.id, r.fullPath === oldPath ? target : swapPrefix(r.fullPath, oldPath, target, r)]));
  const dropped = route.params.filter((p) => !patternParams(target).includes(p));
  if (dropped.length) {
    const ids = new Set(moved.map((r) => r.id));
    const filled = allLinks(app).find((l) => l.routeId && ids.has(l.routeId) && dropped.some((p) => p in l.params));
    if (filled) fail(filled.node, `${target} drops :${dropped.join(", :")}, which this link fills; change the link first`);
    const read = paramUsesIn(app, route).find((u) => dropped.includes(u.name));
    if (read) fail(read.node, `${target} drops :${read.name}, which this code reads`);
  }
  const changes: CommitChange[] = [declaredPathEdit(app, route, target)];
  // Absolute child paths (`<Route path="/users/new">` under `/users`) carry the parent's path.
  for (const child of moved.slice(1)) {
    if (child.pathNode && stringValue(child.pathNode)?.startsWith("/")) changes.push(replace(child.pathNode, literal(child.pathNode, newFull.get(child.id)!)));
  }
  changes.push(...retarget(app, newFull, new Set(moved.map((r) => r.id))));
  return changes;
}

function swapPrefix(path: string, from: string, to: string, route: Route): string {
  if (path === from) return to;
  if (!path.startsWith(from === "/" ? "/" : from + "/")) fail(routeWhere(route), `${path} is not under ${from}`);
  return joinPaths(to, path.slice(from.length).replace(/^\//, ""));
}

function literal(like: SgNode, text: string): string {
  return urlLiteral(like, text, []);
}

/** The path string's new value: relative to what the literal is joined to (the parent, plus any `prefix()`). */
function declaredPathEdit(app: App, route: Route, target: string): CommitChange {
  const node = route.pathNode;
  const declared = stringValue(node);
  if (!node || declared === null) fail(routeWhere(route), `${route.id}'s path is not a string literal`);
  if (declared.startsWith("/")) return replace(node, literal(node, target));
  const own = splitPath(declared).length;
  const base = "/" + splitPath(route.fullPath).slice(0, splitPath(route.fullPath).length - own).join("/");
  const parent = app.routes.find((r) => r.id === route.parentId);
  if (base !== "/" && !target.startsWith(base + "/")) fail(node, `${target} is not under ${base}, where ${route.id} is nested${parent ? ` (in ${parent.id})` : ""}; move the route instead`);
  return replace(node, literal(node, target.slice(base === "/" ? 1 : base.length + 1)));
}

/** Rewrite links that reach moved routes, and relative links whose meaning the move changes. */
function retarget(app: App, newFull: Map<string, string>, movedIds: Set<string>): CommitChange[] {
  const changes: CommitChange[] = [];
  const byId = new Map(app.routes.map((r) => [r.id, r]));
  for (const link of allLinks(app)) {
    const toNode = unwrap(link.toNode);
    const url = urlText(toNode);
    if (!toNode || !url) continue;
    const reaches = link.routeId !== null && movedIds.has(link.routeId);
    if (link.pattern) {
      if (!reaches) continue;
      const pattern = newFull.get(link.routeId!)!;
      changes.push(replace(toNode, urlLiteral(toNode, pattern, url.parts)));
      continue;
    }
    if (link.relative) {
      const from = routeOfIn(app, link.node);
      const fromMoves = !!from && movedIds.has(from.id);
      if (!reaches && !fromMoves) continue;
      if (!from) fail(link.node, `relative link to ${link.to}: the route it is in is not known; make it absolute first`);
      const oldTarget = resolveRelative(from, url.text);
      const newTarget = reaches ? rewriteUrl(oldTarget, byId.get(link.routeId!)!.fullPath, newFull.get(link.routeId!)!) : oldTarget;
      const newFrom = { ...from, fullPath: newFull.get(from.id) ?? from.fullPath };
      if (newTarget !== null && resolveRelative(newFrom, url.text) === newTarget) continue;
      fail(link.node, `relative link ${JSON.stringify(link.to)} would point elsewhere after the move; make it absolute first`);
    }
    if (!reaches) continue;
    const old = byId.get(link.routeId!)!;
    const rewritten = rewriteUrl(url.text, old.fullPath, newFull.get(old.id)!);
    if (rewritten === null) fail(link.node, `can't carry ${link.to} over to ${newFull.get(old.id)}: a param it needs is missing`);
    changes.push(replace(toNode, urlLiteral(toNode, rewritten, url.parts)));
  }
  return changes;
}

// ── renameParam ────────────────────────────────────────────────────────────

/**
 * Rename a URL param: in the pattern that declares it (`route` or the
 * ancestor whose path has `:from`), and every read of it in that route and
 * its descendants (`params.from`, `useParams()`), plus `generatePath()`
 * params objects for those routes.
 */
export function renameParamIn(app: App, route: Route, from: string, to: string): CommitChange[] {
  if (!IDENTIFIER.test(to)) fail(routeWhere(route), `${JSON.stringify(to)} is not a valid param name`);
  if (!route.params.includes(from)) fail(routeWhere(route), `${route.fullPath} has no param :${from}`);
  if (route.params.includes(to)) fail(routeWhere(route), `${route.fullPath} already has a param :${to}`);
  let declaring: Route | undefined = route;
  while (declaring && !patternParams("/" + (declaring.path ?? "")).includes(from)) declaring = app.routes.find((r) => r.id === declaring!.parentId);
  if (!declaring) fail(routeWhere(route), `no route above ${route.id} declares :${from} in its own path`);
  const node = declaring.pathNode!;
  const changes: CommitChange[] = [replace(node, literal(node, renamePatternParam(stringValue(node)!, from, to)))];
  for (const use of paramUsesIn(app, declaring)) {
    if (use.name !== from) continue;
    if (use.form === "member" || use.form === "key") changes.push(replace(use.node, to));
    else if (use.form === "subscript") changes.push(replace(use.node, literal(use.node, to)));
    else changes.push(replace(use.node, `${to}: ${use.node.text()}`));
  }
  const affected = new Set([declaring, ...descendants(app, declaring)].map((r) => r.id));
  for (const link of allLinks(app)) {
    if (!link.pattern || !link.routeId || !affected.has(link.routeId)) continue;
    const toNode = unwrap(link.toNode)!;
    const url = urlText(toNode)!;
    changes.push(replace(toNode, urlLiteral(toNode, renamePatternParam(url.text, from, to), url.parts)));
    const object = unwrap(link.node.field("arguments")?.children().filter((c) => c.isNamed())[1] ?? null);
    if (object?.kind() !== "object") continue;
    for (const entry of object.children()) {
      if (entry.kind() === "pair" && (stringValue(entry.field("key")) ?? entry.field("key")!.text()) === from) changes.push(replace(entry.field("key")!, to));
      else if (entry.kind() === "shorthand_property_identifier" && entry.text() === from) changes.push(replace(entry, `${to}: ${from}`));
    }
  }
  changes.push(...useParamsTypeEdits([declaring, ...descendants(app, declaring)], from, to));
  return changes;
}

/** `useParams<{ id: string }>()`: the type argument's property, in the routes' own code. */
function useParamsTypeEdits(routes: Route[], from: string, to: string): CommitChange[] {
  const out: CommitChange[] = [];
  const seen = new Set<string>();
  for (const route of routes) {
    const scope = route.moduleNode ?? route.componentNode;
    if (!scope) continue;
    for (const call of scope.findAll({ rule: { kind: "call_expression", has: { field: "type_arguments", kind: "type_arguments" } } })) {
      if (calleeApi(call)?.name !== "useParams" || seen.has(call.key())) continue;
      seen.add(call.key());
      for (const name of call.field("type_arguments")!.findAll({ rule: { kind: "property_identifier", inside: { kind: "property_signature", field: "name" } } })) {
        if (name.text() === from) out.push(replace(name, to));
      }
      for (const literalType of call.field("type_arguments")!.findAll({ rule: { kind: "string", inside: { kind: "literal_type" } } })) {
        if (stringValue(literalType) === from) out.push(replace(literalType, literal(literalType, to)));
      }
    }
  }
  return out;
}

// ── addRoute ───────────────────────────────────────────────────────────────

export interface AddRouteOptions {
  /** The route to nest in; omitted: next to the top-level routes. */
  parent?: Route | null;
  /** The path, relative to the parent (`":id"`); omit for an index or layout route. */
  path?: string;
  index?: boolean;
  /** The element to render (`"<User />"`), as code. */
  element?: string;
}

/** Add a route where the app declares its routes: a route object or a `<Route>`. */
export function addRouteIn(app: App, options: AddRouteOptions): CommitChange[] {
  for (const key of Object.keys(options)) if (!["parent", "path", "index", "element"].includes(key)) throw new Error(`reactRouter: addRoute: unknown option ${key}`);
  const parent = options.parent ?? null;
  const index = !!options.index;
  if (index && options.path) throw new Error("reactRouter: addRoute: an index route has no path");
  const fullPath = joinPaths(parent?.fullPath ?? "/", options.path ?? null);
  const clash = app.routes.find((r) => !r.layout && r.index === index && r.fullPath === fullPath && (options.path || index));
  if (clash) fail(routeWhere(clash), `${fullPath} is already a route (${clash.id})`);
  const top = app.routes.find((r) => r.parentId === null);
  if (!parent && !top) throw new Error(`reactRouter: addRoute: no routes in ${app.dir} to add next to; pass a parent`);
  return (parent ?? top)!.source === "object" ? addObjectRoute(app, parent, options) : addElementRoute(app, parent, options);
}

/**
 * Append `value` to an array or object literal, after its last item.
 * ast-edit's insertAfter leaves out the comma when the list is one item on
 * one line (GAPS.md), so that case rebuilds the list.
 */
function appendItem(list: SgNode, value: string): CommitChange {
  const items = list.children().filter((c) => c.isNamed() && c.kind() !== "comment");
  const [open, close] = list.kind() === "object" ? ["{ ", " }"] : ["[", "]"];
  if (items.length === 0) return replace(list, code(`${open}${value}${close}`));
  const hasComma = list.children().some((c) => c.text() === ",");
  if (items.length === 1 && !hasComma) return replace(list, code(`${open}$ITEM, ${value}${close}`, { ITEM: items[0] }));
  return insertAfter(items[items.length - 1], code(value));
}

function addObjectRoute(app: App, parent: Route | null, options: AddRouteOptions): CommitChange[] {
  const fields = [options.index ? "index: true" : options.path ? `path: ${JSON.stringify(options.path)}` : null, options.element ? `element: ${options.element}` : null].filter(Boolean);
  const object = `{ ${fields.join(", ")} }`;
  if (parent) {
    const children = property(parent.node, "children");
    const array = unwrap(children);
    if (array?.kind() === "array") return [appendItem(array, object)];
    if (children) fail(parent.node, "its children are not an array literal");
    return [appendItem(parent.node, `children: [${object}]`)];
  }
  const tops = app.routes.filter((r) => r.parentId === null && r.source === "object");
  if (new Set(tops.map((r) => r.node.parent()?.key())).size > 1) throw new Error("reactRouter: addRoute: the app has several route arrays; pass a parent");
  return [appendItem(tops[0].node.parent()!, object)];
}

function addElementRoute(app: App, parent: Route | null, options: AddRouteOptions): CommitChange[] {
  const attrs = [options.index ? "index" : options.path ? `path=${JSON.stringify(options.path)}` : null, options.element ? `element={${options.element}}` : null].filter(Boolean);
  const tag = app.routes.find((r) => r.source === "jsx")?.node;
  const tagName = tag ? (tag.kind() === "jsx_element" ? tag.field("open_tag")! : tag).field("name")!.text() : "Route";
  const element = `<${tagName} ${attrs.join(" ")} />`;
  if (parent) {
    if (parent.node.kind() === "jsx_self_closing_element") {
      const open = parent.node.text().replace(/\s*\/>$/, ">");
      return [replace(parent.node, code(`${open}\n${element}\n</${tagName}>`))];
    }
    const children = jsxChildren(parent.node);
    if (children.length) return [insertAfter(children[children.length - 1], code(element))];
    return [insertAfter(parent.node.field("open_tag")!, code(element))];
  }
  const tops = app.routes.filter((r) => r.parentId === null && r.source === "jsx");
  if (!tops.length) throw new Error("reactRouter: addRoute: no <Route> elements to add next to; pass a parent");
  if (new Set(tops.map((r) => r.node.parent()?.key())).size > 1) throw new Error("reactRouter: addRoute: the app has several <Routes>; pass a parent");
  return [insertAfter(tops[tops.length - 1].node, code(element))];
}

// ── removeRoute ────────────────────────────────────────────────────────────

export interface RemoveRouteOptions {
  /** `lazy` routes: also delete their modules. Default false. */
  deleteModule?: boolean;
  /** Remove even when links still reach it (or its descendants). Default false: throw. */
  keepLinks?: boolean;
}

/** Remove a route and its descendants from where they are declared. */
export function removeRouteIn(app: App, route: Route, options: RemoveRouteOptions = {}): CommitChange[] {
  for (const key of Object.keys(options)) if (!["deleteModule", "keepLinks"].includes(key)) throw new Error(`reactRouter: removeRoute: unknown option ${key}`);
  const gone = [route, ...descendants(app, route)];
  const ids = new Set(gone.map((r) => r.id));
  if (!options.keepLinks) {
    const inbound = allLinks(app).find((l) => l.routeId && ids.has(l.routeId) && !gone.some((r) => holds(r, l.node)));
    if (inbound) fail(inbound.node, `${inbound.via} ${JSON.stringify(inbound.to)} links to ${inbound.routeId}, which removing ${route.id} removes; change the link first or pass { keepLinks: true }`);
  }
  const out: CommitChange[] = [remove(route.node)];
  if (options.deleteModule) {
    const stillUsed = new Set(app.routes.filter((r) => !ids.has(r.id)).map((r) => r.file));
    for (const r of gone) if (r.file && files.exists(r.file) && !stillUsed.has(r.file)) out.push(deleteFile(r.file));
  }
  return out;
}

function holds(route: Route, node: SgNode): boolean {
  return [route.componentNode, route.loaderNode, route.actionNode].some(
    (h) => !!h && fileOf(h) === fileOf(node) && h.range().start.index <= node.range().start.index && node.range().end.index <= h.range().end.index,
  );
}

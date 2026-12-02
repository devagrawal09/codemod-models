// Edit helpers: each returns CommitChange[] and never commits. Strict: when a
// change can't be made safely, they throw naming the file, line and why.

import { symbols, type SgNode } from "codemod/ast-grep";
import { code, createFile, deleteFile, ensureImport, insertAfter, moveFile, remove, replace } from "codemod/ast-edit";
import { files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { calleeApi } from "./apis.ts";
import { fileOf, jsxChildren, property, rootOf, stringValue, unwrap, urlLiteral, urlText, where } from "./ast.ts";
import { allLinks, resolveRelative } from "./links.ts";
import { descendants, paramUsesIn } from "./params.ts";
import { flatFileName, flatName, flatParent, joinPaths, patternParams, renameParamIn as renamePatternParam, rewriteUrl, splitPath } from "./paths.ts";
import { flatInfoOf, routeOfIn, type App, type Route } from "./routes.ts";
import { TABLES } from "./version.ts";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function fail(at: SgNode | string, why: string): never {
  throw new Error(`reactRouter: ${typeof at === "string" ? at : where(at)}: ${why}`);
}

function routeWhere(route: Route): string {
  if (route.source === "fs" || route.source === "root") return route.file ?? route.id;
  return where(route.node);
}

// ── Import of a React Router API, from the right module for the version ────

/** `ensureImport` for a React Router API, from the module the app's version exports it from. */
export function ensureApiIn(app: App, node: SgNode, name: string, kind: keyof (typeof TABLES)[7] = "components") {
  const from = TABLES[app.version.version][kind];
  if (!from) fail(node, `React Router ${app.version.version} has no ${kind} module for ${name}`);
  return ensureImport(node, { from, name });
}

// ── renameRoutePath ────────────────────────────────────────────────────────

/**
 * Change a route's URL pattern to `newPath` (a full path, `/members/:id`):
 * its declaration (the path string, or the file names of a file route and its
 * descendants), and every link, redirect, `href()` pattern and route id
 * string that pointed at it or below it.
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
  const changes: CommitChange[] = [];
  const idChanges = new Map<string, string>();
  if (route.source === "fs") changes.push(...renameFlat(app, route, target, idChanges));
  else changes.push(declaredPathEdit(app, route, target));
  // Absolute child paths (`<Route path="/users/new">` under `/users`) carry the parent's path.
  for (const child of moved.slice(1)) {
    if (child.pathNode && stringValue(child.pathNode)?.startsWith("/")) changes.push(replace(child.pathNode, literal(child.pathNode, newFull.get(child.id)!)));
  }
  changes.push(...retarget(app, newFull, new Set(moved.map((r) => r.id))));
  changes.push(...routeIdEdits(app, idChanges));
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

/** File routes: rename the route's flat name (and its descendants'), moving each module and folder. */
function renameFlat(app: App, route: Route, target: string, idChanges: Map<string, string>): CommitChange[] {
  const info = flatInfoOf(route)!;
  const parent = app.routes.find((r) => r.id === route.parentId);
  const parentInfo = parent ? flatInfoOf(parent) : null;
  const parentFull = parent?.fullPath ?? "/";
  const parentRaw = parentInfo ? parentInfo.flat.raw.length : 0;
  if (parentFull !== "/" && !target.startsWith(parentFull + "/"))
    fail(routeWhere(route), `${target} is not under ${parentFull}, so ${route.id} would leave ${parent!.id}'s layout; move the file yourself`);
  const ownRaw = info.flat.raw.slice(parentRaw);
  const leadingPathless: string[] = [];
  for (const raw of ownRaw) {
    if (raw.startsWith("_") && raw !== "_index") leadingPathless.push(raw);
    else break;
  }
  const ownUrl = ownRaw.slice(leadingPathless.length);
  const newSegments = splitPath(target).slice(splitPath(parentFull).length);
  const encoded = splitPath(flatFileName("/" + newSegments.join("/"))).length ? flatFileName("/" + newSegments.join("/")).split(".").filter((s) => s !== "_index") : [];
  // Keep a trailing `_` (which un-nests a segment) where the old name had one, segment for segment.
  const kept = encoded.map((segment, i) => (ownUrl[i]?.endsWith("_") && i < ownUrl.length - 1 && !segment.endsWith("_") ? `${segment}_` : segment));
  const oldName = info.flat.name;
  const newName = [...info.flat.raw.slice(0, parentRaw), ...leadingPathless, ...kept].join(".");
  const others = app.routes.map(flatInfoOf).filter((i): i is NonNullable<typeof i> => !!i && i.base === info.base);
  const newFlat = flatName(`${newName}.tsx`, info.flat.id.slice(0, -oldName.length - 1))!;
  const otherFlats = others.filter((o) => o.flat.name !== oldName && !o.flat.name.startsWith(oldName + ".")).map((o) => o.flat);
  const newParent = flatParent(newFlat, otherFlats);
  if ((newParent?.id ?? null) !== (parentInfo?.flat.id ?? null))
    fail(routeWhere(route), `as ${newName}, ${route.id} would nest in ${newParent?.id ?? "the root"} instead of ${parent?.id ?? "the root"}`);
  const taken = others.find((o) => o.flat.name === newName);
  if (taken) fail(routeWhere(route), `${newName} is already a route (${taken.flat.id})`);
  const changes: CommitChange[] = [];
  const moves = new Map<string, string>();
  for (const moved of [route, ...descendants(app, route)]) {
    const mi = flatInfoOf(moved);
    if (!mi || (mi.flat.name !== oldName && !mi.flat.name.startsWith(oldName + "."))) continue;
    const renamed = newName + mi.flat.name.slice(oldName.length);
    idChanges.set(moved.id, mi.flat.id.slice(0, -mi.flat.name.length) + renamed);
    const oldPrefix = mi.folder ?? moved.file!.replace(/\.[^./]+$/, "");
    const newPrefix = `${mi.base}/${renamed}`;
    for (const file of mi.folder ? files.list(`${mi.folder}/**/*`) : [moved.file!]) moves.set(file, newPrefix + file.slice(oldPrefix.length));
    changes.push(...typegenImportFix(moved, mi.folder ? null : mi.flat.name, mi.folder ? null : renamed));
  }
  return [...changes, ...movesWithImports(moves)];
}

/** The moves, and the relative import specifiers they change, in moved files and in the files that import them. */
function movesWithImports(moves: Map<string, string>): CommitChange[] {
  const changes: CommitChange[] = [];
  for (const [from, to] of moves) changes.push(moveFile(from, to));
  const seen = new Set<string>();
  for (const [from, to] of moves) {
    if (!/\.(tsx?|jsx?|mts|mjs)$/.test(from)) continue;
    for (const edge of symbols("tsx").importers.get(rootOf(from)) ?? []) {
      // `site` is the import or export statement; dynamic `import()` calls have no `source` field and are left alone.
      const source = edge.site.field("source");
      const specifier = stringValue(source);
      if (!source || !specifier?.startsWith(".") || seen.has(source.key())) continue;
      seen.add(source.key());
      const importer = fileOf(source);
      const next = relativeSpecifier(moves.get(importer) ?? importer, to, specifier);
      if (next !== specifier) changes.push(replace(source, literal(source, next)));
    }
  }
  return changes;
}

/** `import type { Route } from "./+types/users"` in a moved route module follows the module's new name. */
function typegenImportFix(route: Route, oldBase: string | null, newBase: string | null): CommitChange[] {
  if (!route.moduleNode || oldBase === null || newBase === null) return [];
  const out: CommitChange[] = [];
  for (const source of route.moduleNode.findAll({ rule: { kind: "string", inside: { kind: "import_statement", field: "source" } } })) {
    if (stringValue(source) === `./+types/${oldBase}`) out.push(replace(source, literal(source, `./+types/${newBase}`)));
  }
  return out;
}

function relativeSpecifier(importer: string, target: string, like: string): string {
  const fromDir = importer.split("/").slice(0, -1);
  const to = target.split("/");
  let i = 0;
  while (i < fromDir.length && i < to.length - 1 && fromDir[i] === to[i]) i++;
  const ups = fromDir.length - i;
  let spec = [...Array(ups).fill(".."), ...to.slice(i)].join("/");
  if (!spec.startsWith(".")) spec = `./${spec}`;
  const ext = like.match(/\.(tsx?|jsx?|mjs|mts)$/)?.[0];
  return ext ? spec : spec.replace(/\.(tsx?|jsx?|mjs|mts)$/, "").replace(/\/(route|index)$/, (m) => (like.endsWith(m) ? m : ""));
}

/** `useRouteLoaderData("routes/users")`: route id strings that name a renamed file route. */
function routeIdEdits(app: App, idChanges: Map<string, string>): CommitChange[] {
  if (idChanges.size === 0) return [];
  const out: CommitChange[] = [];
  const prefix = app.dir === "." ? "" : `${app.dir}/`;
  for (const file of files.list(`${prefix}**/*.{tsx,ts,jsx,js}`)) {
    if (file.includes("node_modules/") || !files.read(file).includes("useRouteLoaderData")) continue;
    for (const call of rootOf(file).findAll({ rule: { kind: "call_expression" } })) {
      if (calleeApi(call)?.name !== "useRouteLoaderData") continue;
      const arg = call.field("arguments")?.children().find((c) => c.isNamed()) ?? null;
      const id = stringValue(arg);
      if (arg && id !== null && idChanges.has(id)) out.push(replace(arg, literal(arg, idChanges.get(id)!)));
    }
  }
  return out;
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
 * its descendants (`params.from`, `useParams()`), plus `href()` and
 * `generatePath()` params objects for those routes.
 */
export function renameParamIn(app: App, route: Route, from: string, to: string): CommitChange[] {
  if (!IDENTIFIER.test(to)) fail(routeWhere(route), `${JSON.stringify(to)} is not a valid param name`);
  if (!route.params.includes(from)) fail(routeWhere(route), `${route.fullPath} has no param :${from}`);
  if (route.params.includes(to)) fail(routeWhere(route), `${route.fullPath} already has a param :${to}`);
  let declaring: Route | undefined = route;
  while (declaring && !patternParams("/" + (declaring.path ?? "")).includes(from)) declaring = app.routes.find((r) => r.id === declaring!.parentId);
  if (!declaring) fail(routeWhere(route), `no route above ${route.id} declares :${from} in its own path`);
  const changes: CommitChange[] = [];
  if (declaring.source === "fs") {
    changes.push(...renameFlatParam(app, declaring, from, to));
  } else {
    const node = declaring.pathNode!;
    changes.push(replace(node, literal(node, renamePatternParam(stringValue(node)!, from, to))));
  }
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

function renameFlatParam(app: App, route: Route, from: string, to: string): CommitChange[] {
  const ids = new Map<string, string>();
  // A param rename keeps the URL's shape, so the flat names change in the `$from` segment only.
  const info = flatInfoOf(route)!;
  const index = info.flat.raw.findIndex((raw) => raw === `$${from}` || raw === `($${from})`);
  if (index < 0) fail(routeWhere(route), `${route.id} doesn't declare $${from} in its file name`);
  const oldName = info.flat.name;
  const raw = [...info.flat.raw];
  raw[index] = raw[index].replace(`$${from}`, `$${to}`);
  const newName = raw.join(".");
  const changes: CommitChange[] = [];
  const moves = new Map<string, string>();
  for (const moved of [route, ...descendants(app, route)]) {
    const mi = flatInfoOf(moved);
    if (!mi || (mi.flat.name !== oldName && !mi.flat.name.startsWith(oldName + "."))) continue;
    const renamed = newName + mi.flat.name.slice(oldName.length);
    ids.set(moved.id, mi.flat.id.slice(0, -mi.flat.name.length) + renamed);
    const oldPrefix = mi.folder ?? moved.file!.replace(/\.[^./]+$/, "");
    const newPrefix = `${mi.base}/${renamed}`;
    for (const file of mi.folder ? files.list(`${mi.folder}/**/*`) : [moved.file!]) moves.set(file, newPrefix + file.slice(oldPrefix.length));
    changes.push(...typegenImportFix(moved, mi.folder ? null : mi.flat.name, mi.folder ? null : renamed));
  }
  return [...changes, ...movesWithImports(moves), ...routeIdEdits(app, ids)];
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
  /** The route to nest in; omitted: the top level (under the root route in framework apps). */
  parent?: Route | null;
  /** The path, relative to the parent (`":id"`); omit for an index or layout route. */
  path?: string;
  index?: boolean;
  /**
   * Framework and file routes: the module, relative to the app directory
   * (`"routes/users.tsx"`). Created from `moduleText` when it doesn't exist.
   * Defaults to the file route name for the path.
   */
  file?: string;
  /** The new module's text. Defaults to a component that renders nothing. */
  moduleText?: string;
  /** Data and declarative routes: the element to render (`"<User />"`), as code. */
  element?: string;
}

/** Add a route where the app declares its routes: routes.ts, a file under app/routes, a route object, or a `<Route>`. */
export function addRouteIn(app: App, options: AddRouteOptions): CommitChange[] {
  for (const key of Object.keys(options)) if (!["parent", "path", "index", "file", "moduleText", "element"].includes(key)) throw new Error(`reactRouter: addRoute: unknown option ${key}`);
  const parent = options.parent ?? null;
  const index = !!options.index;
  if (index && options.path) throw new Error("reactRouter: addRoute: an index route has no path");
  const fullPath = joinPaths(parent?.fullPath ?? "/", options.path ?? null);
  const source = parent ? (parent.source === "root" ? topSource(app, parent) : parent.source) : topSource(app, null);
  const clash = app.routes.find((r) => !r.layout && r.index === index && r.fullPath === fullPath && (options.path || index));
  if (clash) fail(routeWhere(clash), `${fullPath} is already a route (${clash.id})`);
  if (source === "config") return addConfigRoute(app, parent, options, fullPath);
  if (source === "fs") return addFlatRoute(app, parent, options, fullPath);
  if (source === "object") return addObjectRoute(app, parent, options);
  return addElementRoute(app, parent, options);
}

function topSource(app: App, root: Route | null): Route["source"] {
  if (app.appDirectory) {
    const config = app.routes.find((r) => r.source === "config");
    if (config || files.list(`${app.appDirectory}/routes.*`).length) {
      // A routes.ts that only spreads flatRoutes() still takes new file routes.
      const top = app.routes.filter((r) => r.parentId === (root?.id ?? "root") || (!root && r.parentId === null && r.source !== "root"));
      if (top.length && top.every((r) => r.source === "fs")) return "fs";
      return "config";
    }
    return "fs";
  }
  const top = app.routes.find((r) => r.parentId === null);
  if (!top) throw new Error(`reactRouter: addRoute: no routes in ${app.dir} to add next to; pass a parent`);
  return top.source;
}

function moduleTextFor(file: string, options: AddRouteOptions): string {
  if (options.moduleText !== undefined) return options.moduleText;
  const base = file.split("/").pop()!.replace(/\.[^.]+$/, "");
  const words = base.replace(/\[|\]/g, "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("").replace(/^\d/, "R$&") || "Route";
  return `export default function ${name}() {\n  return null;\n}\n`;
}

function addConfigRoute(app: App, parent: Route | null, options: AddRouteOptions, fullPath: string): CommitChange[] {
  const configFile = files.list(`${app.appDirectory}/routes.*`).find((f) => /\.(tsx?|jsx?|mts|mjs)$/.test(f))!;
  const root = rootOf(configFile);
  const file = options.file ?? `routes/${flatFileName(fullPath, { index: !!options.index })}.tsx`;
  const changes: CommitChange[] = [];
  const api = options.index ? "index" : options.path ? "route" : "layout";
  const { name, edit } = ensureApiIn(app, root, api, "config");
  if (edit) changes.push(edit);
  const call = options.index || !options.path ? `${name}(${JSON.stringify(file)})` : `${name}(${JSON.stringify(options.path)}, ${JSON.stringify(file)})`;
  const array = parent && parent.source === "config" ? childrenArray(parent.node) : topArray(root);
  if (array) changes.push(appendItem(array, call));
  else if (parent) {
    const args = parent.node.field("arguments")!;
    const last = args.children().filter((c) => c.isNamed() && c.kind() !== "comment").pop()!;
    changes.push(insertAfter(last, code(`[${call}]`)));
  } else fail(configFile, "its default export is not an array literal");
  const modulePath = `${app.appDirectory}/${file}`;
  if (!files.exists(modulePath)) changes.push(createFile(modulePath, moduleTextFor(modulePath, options)));
  return changes;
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

function childrenArray(call: SgNode): SgNode | null {
  const args = call.field("arguments")!.children().filter((c) => c.isNamed());
  return args.map(unwrap).find((a) => a?.kind() === "array") ?? null;
}

function topArray(root: SgNode): SgNode | null {
  for (const statement of root.children()) {
    if (statement.kind() !== "export_statement" || !statement.children().some((c) => c.text() === "default")) continue;
    const value = unwrap(statement.field("value") ?? statement.field("declaration"));
    if (value?.kind() === "array") return value;
  }
  return null;
}

function addFlatRoute(app: App, parent: Route | null, options: AddRouteOptions, fullPath: string): CommitChange[] {
  const parentInfo = parent ? flatInfoOf(parent) : null;
  const base = parentInfo?.base ?? app.routes.map(flatInfoOf).find(Boolean)?.base ?? `${app.appDirectory}/routes`;
  const own = flatFileName("/" + (options.path ?? ""), { index: !!options.index }).split(".");
  const ownSegments = options.path || options.index ? own.filter((s) => !(s === "_index" && !options.index)) : [];
  if (!options.path && !options.index && !options.file) throw new Error("reactRouter: addRoute: a pathless layout file route needs a file name (`_name.tsx`)");
  const name = options.file
    ? options.file.replace(/^routes\//, "").replace(/\.[^./]+$/, "")
    : [...(parentInfo ? [parentInfo.flat.name] : []), ...ownSegments].join(".");
  const file = options.file ? `${app.appDirectory}/${options.file}` : `${base}/${name}.tsx`;
  const flat = flatName(file.slice(base.length + 1), base.split("/").pop())!;
  const others = app.routes.map(flatInfoOf).filter((i): i is NonNullable<typeof i> => !!i).map((i) => i.flat);
  const nested = flatParent(flat, others);
  if ((nested?.id ?? null) !== (parentInfo?.flat.id ?? null)) fail(file, `this file would nest in ${nested?.id ?? "the root"}, not ${parent?.id ?? "the root"}`);
  if (files.exists(file)) fail(file, "already exists");
  void fullPath;
  return [createFile(file, moduleTextFor(file, options))];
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
  /** Framework routes and `lazy` routes: also delete their modules. Default false. */
  deleteModule?: boolean;
  /** Remove even when links still reach it (or its descendants). Default false: throw. */
  keepLinks?: boolean;
}

/** Remove a route and its descendants from where they are declared. */
export function removeRouteIn(app: App, route: Route, options: RemoveRouteOptions = {}): CommitChange[] {
  for (const key of Object.keys(options)) if (!["deleteModule", "keepLinks"].includes(key)) throw new Error(`reactRouter: removeRoute: unknown option ${key}`);
  if (route.source === "root") fail(routeWhere(route), "the root route can't be removed");
  const gone = [route, ...descendants(app, route)];
  const ids = new Set(gone.map((r) => r.id));
  if (!options.keepLinks) {
    const inbound = allLinks(app).find((l) => l.routeId && ids.has(l.routeId) && !gone.some((r) => holds(r, l.node)));
    if (inbound) fail(inbound.node, `${inbound.via} ${JSON.stringify(inbound.to)} links to ${inbound.routeId}, which removing ${route.id} removes; change the link first or pass { keepLinks: true }`);
  }
  if (route.source === "fs") {
    const out: CommitChange[] = [];
    for (const r of gone) {
      const info = flatInfoOf(r);
      if (!info) continue;
      for (const file of info.folder ? files.list(`${info.folder}/**/*`) : [r.file!]) out.push(deleteFile(file));
    }
    return out;
  }
  const out: CommitChange[] = [remove(route.node)];
  if (options.deleteModule) {
    const stillUsed = new Set(app.routes.filter((r) => !ids.has(r.id)).map((r) => r.file));
    for (const r of gone) if (r.file && files.exists(r.file) && !stillUsed.has(r.file)) out.push(deleteFile(r.file));
  }
  return out;
}

function holds(route: Route, node: SgNode): boolean {
  if (route.file && route.file === fileOf(node) && (route.source === "fs" || route.source === "config" || route.source === "root")) return true;
  return [route.componentNode, route.loaderNode, route.actionNode].some(
    (h) => !!h && fileOf(h) === fileOf(node) && h.range().start.index <= node.range().start.index && node.range().end.index <= h.range().end.index,
  );
}

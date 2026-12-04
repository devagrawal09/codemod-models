// Edit helpers: each returns CommitChange[] and never commits. Strict: when a
// change can't be made safely, they throw naming the file, line and why.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { ensureImport, replace } from "codemod/ast-edit";
import { createFile, deleteFile, moveFile } from "codemod/files";
import { files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { calleeApi } from "./apis.ts";
import { fileOf, rootOf, stringValue, unwrap, urlLiteral, urlText, where } from "./ast.ts";
import { allLinks, resolveRelative } from "./links.ts";
import { descendants, paramUsesIn } from "./params.ts";
import { flatFileName, flatName, flatParent, joinPaths, patternParams, renameParamIn as renamePatternParam, rewriteUrl, splitPath } from "./paths.ts";
import { flatInfoOf, routeOfIn, type App, type Route } from "./routes.ts";
import { MODULES_FOR, type ApiKind } from "./version.ts";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function fail(at: SgNode | string, why: string): never {
  throw new Error(`remix: ${typeof at === "string" ? at : where(at)}: ${why}`);
}

function routeWhere(route: Route): string {
  return route.file;
}

// ── Import of a Remix API, from the module that exports its kind ───────────

/** `ensureImport` for a Remix API, from the module that exports its kind. */
export function ensureApiIn(node: SgNode, name: string, kind: ApiKind = "components") {
  return ensureImport(node, { from: MODULES_FOR[kind], name });
}

// ── renameRoutePath ────────────────────────────────────────────────────────

/**
 * Change a route's URL pattern to `newPath` (a full path, `/members/:id`):
 * the file names of the route and its descendants (folders move whole), and
 * every link, redirect, pattern and route id string that pointed at it or
 * below it.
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
  changes.push(...renameFlat(app, route, target, idChanges));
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
    const oldPrefix = mi.folder ?? moved.file.replace(/\.[^./]+$/, "");
    const newPrefix = `${mi.base}/${renamed}`;
    for (const file of mi.folder ? files.list(`${mi.folder}/**/*`) : [moved.file]) moves.set(file, newPrefix + file.slice(oldPrefix.length));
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
 * ancestor whose file name has `$from`), and every read of it in that route
 * and its descendants (`params.from`, `useParams()`), plus `generatePath()`
 * params objects for those routes.
 */
export function renameParamIn(app: App, route: Route, from: string, to: string): CommitChange[] {
  if (!IDENTIFIER.test(to)) fail(routeWhere(route), `${JSON.stringify(to)} is not a valid param name`);
  if (!route.params.includes(from)) fail(routeWhere(route), `${route.fullPath} has no param :${from}`);
  if (route.params.includes(to)) fail(routeWhere(route), `${route.fullPath} already has a param :${to}`);
  let declaring: Route | undefined = route;
  while (declaring && !patternParams("/" + (declaring.path ?? "")).includes(from)) declaring = app.routes.find((r) => r.id === declaring!.parentId);
  if (!declaring) fail(routeWhere(route), `no route above ${route.id} declares :${from} in its own path`);
  if (declaring.source !== "fs") fail(routeWhere(route), `${declaring.id} declares :${from} but is not a file route`);
  const changes: CommitChange[] = renameFlatParam(app, declaring, from, to);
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
    const oldPrefix = mi.folder ?? moved.file.replace(/\.[^./]+$/, "");
    const newPrefix = `${mi.base}/${renamed}`;
    for (const file of mi.folder ? files.list(`${mi.folder}/**/*`) : [moved.file]) moves.set(file, newPrefix + file.slice(oldPrefix.length));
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
  /** The route to nest in; omitted: the top level (under the root route). */
  parent?: Route | null;
  /** The path, relative to the parent (`":id"`); omit for an index or layout route. */
  path?: string;
  index?: boolean;
  /**
   * The module, relative to the app directory (`"routes/users.tsx"`).
   * Created from `moduleText` when it doesn't exist. Defaults to the file
   * route name for the path.
   */
  file?: string;
  /** The new module's text. Defaults to a component that renders nothing. */
  moduleText?: string;
}

/** Add a file route: a new module under app/routes, named for its path under the parent. */
export function addRouteIn(app: App, options: AddRouteOptions): CommitChange[] {
  for (const key of Object.keys(options)) if (!["parent", "path", "index", "file", "moduleText"].includes(key)) throw new Error(`remix: addRoute: unknown option ${key}`);
  const parent = options.parent && options.parent.source === "fs" ? options.parent : null;
  const index = !!options.index;
  if (index && options.path) throw new Error("remix: addRoute: an index route has no path");
  if (!app.appDirectory) throw new Error(`remix: addRoute: ${app.dir} has no app/root, so no file routes to add to`);
  const fullPath = joinPaths(options.parent?.fullPath ?? "/", options.path ?? null);
  const clash = app.routes.find((r) => !r.layout && r.index === index && r.fullPath === fullPath && (options.path || index));
  if (clash) fail(routeWhere(clash), `${fullPath} is already a route (${clash.id})`);
  return addFlatRoute(app, parent, options);
}

function moduleTextFor(file: string, options: AddRouteOptions): string {
  if (options.moduleText !== undefined) return options.moduleText;
  const base = file.split("/").pop()!.replace(/\.[^.]+$/, "");
  const words = base.replace(/\[|\]/g, "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("").replace(/^\d/, "R$&") || "Route";
  return `export default function ${name}() {\n  return null;\n}\n`;
}

function addFlatRoute(app: App, parent: Route | null, options: AddRouteOptions): CommitChange[] {
  const parentInfo = parent ? flatInfoOf(parent) : null;
  const base = parentInfo?.base ?? app.routes.map(flatInfoOf).find(Boolean)?.base ?? `${app.appDirectory}/routes`;
  const own = flatFileName("/" + (options.path ?? ""), { index: !!options.index }).split(".");
  const ownSegments = options.path || options.index ? own.filter((s) => !(s === "_index" && !options.index)) : [];
  if (!options.path && !options.index && !options.file) throw new Error("remix: addRoute: a pathless layout file route needs a file name (`_name.tsx`)");
  const name = options.file
    ? options.file.replace(/^routes\//, "").replace(/\.[^./]+$/, "")
    : [...(parentInfo ? [parentInfo.flat.name] : []), ...ownSegments].join(".");
  const file = options.file ? `${app.appDirectory}/${options.file}` : `${base}/${name}.tsx`;
  const flat = flatName(file.slice(base.length + 1), base.split("/").pop())!;
  const others = app.routes.map(flatInfoOf).filter((i): i is NonNullable<typeof i> => !!i).map((i) => i.flat);
  const nested = flatParent(flat, others);
  if ((nested?.id ?? null) !== (parentInfo?.flat.id ?? null)) fail(file, `this file would nest in ${nested?.id ?? "the root"}, not ${parent?.id ?? "the root"}`);
  if (files.exists(file)) fail(file, "already exists");
  return [createFile(file, moduleTextFor(file, options))];
}

// ── removeRoute ────────────────────────────────────────────────────────────

export interface RemoveRouteOptions {
  /** Remove even when links still reach it (or its descendants). Default false: throw. */
  keepLinks?: boolean;
}

/** Remove a file route and its descendants: their modules, folders whole. */
export function removeRouteIn(app: App, route: Route, options: RemoveRouteOptions = {}): CommitChange[] {
  for (const key of Object.keys(options)) if (key !== "keepLinks") throw new Error(`remix: removeRoute: unknown option ${key}`);
  if (route.source === "root") fail(routeWhere(route), "the root route can't be removed");
  const gone = [route, ...descendants(app, route)];
  const ids = new Set(gone.map((r) => r.id));
  if (!options.keepLinks) {
    const inbound = allLinks(app).find((l) => l.routeId && ids.has(l.routeId) && !gone.some((r) => holds(r, l.node)));
    if (inbound) fail(inbound.node, `${inbound.via} ${JSON.stringify(inbound.to)} links to ${inbound.routeId}, which removing ${route.id} removes; change the link first or pass { keepLinks: true }`);
  }
  const out: CommitChange[] = [];
  for (const r of gone) {
    const info = flatInfoOf(r);
    if (!info) continue;
    for (const file of info.folder ? files.list(`${info.folder}/**/*`) : [r.file]) out.push(deleteFile(file));
  }
  return out;
}

function holds(route: Route, node: SgNode): boolean {
  return route.file === fileOf(node);
}

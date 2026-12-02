import { files } from "codemod/files";
import { createFile, deleteFile, moveFile, replace, code } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import type { SgNode } from "codemod/ast-grep";
import { fileForRoutePath, fullPathOfId, paramsOfId, routeIdOfFile, toOfId } from "./paths.ts";
import { joinPath, type Project } from "./project.ts";
import { definitionCall, discoverRoutes, parseFile, type FileRoute } from "./routes.ts";
import { findNavigations, findRouteReads, type RouteDefinition } from "./read.ts";
import { propertyOf, stringNode } from "./bindings.ts";

export interface AddRouteOptions {
  /** A layout route (`posts/route.tsx`) that renders an `<Outlet />` for child routes. */
  layout?: boolean;
  /** Route options as code, by name: `{ loader: "() => fetchPosts()" }`. Without `component`, a placeholder component is added. */
  options?: Record<string, string>;
  /** File extension; default `tsx`. */
  extension?: "tsx" | "ts" | "jsx" | "js";
}

function quote(project: Project, text: string): string {
  const q = project.config.quoteStyle === "double" ? '"' : "'";
  return q + text.replaceAll("\\", "\\\\").replaceAll(q, "\\" + q) + q;
}

function routeFileText(project: Project, id: string, options: AddRouteOptions): string {
  const semi = project.config.semicolons ? ";" : "";
  const given = options.options ?? {};
  const entries = Object.entries(given);
  const placeholder = !("component" in given) && project.adapter !== "vue" && (options.extension ?? "tsx").endsWith("x");
  if (placeholder) entries.unshift(["component", "RouteComponent"]);
  const imports = [`import { createFileRoute${options.layout && placeholder ? ", Outlet" : ""} } from ${quote(project, project.packageName)}${semi}`];
  const body = entries.length ? `{\n${entries.map(([k, v]) => `  ${k}: ${v},`).join("\n")}\n}` : "{}";
  const parts = [imports.join("\n"), `export const Route = createFileRoute(${quote(project, id)})(${body})${semi}`];
  if (placeholder) {
    const jsx = options.layout ? "<Outlet />" : `<div>Hello "${id}"!</div>`;
    parts.push(`function RouteComponent() {\n  return ${jsx}${semi}\n}`);
  }
  return parts.join("\n\n") + "\n";
}

function naming(project: Project) {
  return { indexToken: project.config.indexToken, routeToken: project.config.routeToken, ignorePrefix: project.config.routeFileIgnorePrefix };
}

function sameRoute(a: string, b: string): boolean {
  return a === b;
}

function clash(routes: FileRoute[], id: string): string | null {
  const full = fullPathOfId(id);
  const byId = routes.find((r) => sameRoute(r.id, id));
  if (byId) return `route '${id}' exists (${byId.file})`;
  const byPath = routes.find((r) => r.kind !== "pathless" && r.kind !== "layout" && full !== "" && fullPathOfId(r.id) === full);
  if (byPath) return `'${byPath.id}' (${byPath.file}) already matches ${full}`;
  return null;
}

/** Whether `addRoute(routePath)` would work, and why not. */
export function canAddRoute(project: Project, routePath: string, options: AddRouteOptions = {}): { ok: true } | { ok: false; reason: string } {
  let planned;
  try {
    planned = fileForRoutePath(routePath, naming(project), options);
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
  const file = joinPath(project.config.routesDirectory, planned.file);
  if (files.exists(file)) return { ok: false, reason: `${file} exists` };
  const why = clash(discoverRoutes(project), planned.id);
  return why ? { ok: false, reason: why } : { ok: true };
}

/** A new file route at `routePath` (`/posts/$postId/comments`, `/posts/` for an index). */
export function addRoute(project: Project, routePath: string, options: AddRouteOptions = {}): CommitChange[] {
  const check = canAddRoute(project, routePath, options);
  if (!check.ok) throw new Error(`addRoute('${routePath}'): ${check.reason}`);
  const planned = fileForRoutePath(routePath, naming(project), options);
  const file = joinPath(project.config.routesDirectory, planned.file);
  return [createFile(file, routeFileText(project, planned.id, options))];
}

function replaceString(node: SgNode, value: string): CommitChange {
  const text = node.text();
  const q = text[0]!;
  return replace(node, q + value + q);
}

interface Move {
  route: FileRoute;
  newId: string;
  newFile: string;
  newLazyFile: string | null;
}

function relativeToRoutes(project: Project, path: string): string {
  return path.slice(project.config.routesDirectory.length + 1);
}

/**
 * The route file of `fromId` and those of the routes under it, moved so the
 * subtree's ids start with `toPath` instead. The stem the moved route's file
 * names start with (`posts` in `posts/route.tsx`, `posts.tsx`, `posts.$postId.tsx`)
 * becomes the new path, written the same way (by directory or with dots).
 */
function plan(project: Project, routes: FileRoute[], route: FileRoute, toPath: string): Move[] {
  const n = naming(project);
  if (route.kind === "root") throw new Error(`moveRoute(): the root route can't move`);
  const index = route.id.endsWith("/");
  const target = index ? (toPath.endsWith("/") ? toPath : toPath + "/") : toPath.replace(/\/$/, "");
  const rel = relativeToRoutes(project, route.file);
  const ext = rel.slice(rel.lastIndexOf("."));
  const descendants = routes.filter((r) => r !== route && r.id.startsWith(route.id + "/") && !index);
  if (descendants.length === 0) {
    const planned = fileForRoutePath(target, n, { layout: route.kind === "layout", extension: ext.slice(1) });
    const lazy = route.lazyFile ? fileForRoutePath(target, n, { layout: route.kind === "layout", lazy: true, extension: route.lazyFile.slice(route.lazyFile.lastIndexOf(".") + 1) }) : null;
    return [{ route, newId: planned.id, newFile: joinPath(project.config.routesDirectory, planned.file), newLazyFile: lazy ? joinPath(project.config.routesDirectory, lazy.file) : null }];
  }
  // A subtree: rewrite the shared stem of every file name.
  const stemMatch = new RegExp(`^(.*?)(?:[./]${n.routeToken})?(?:\\.lazy)?\\.(tsx|ts|jsx|js|vue)$`).exec(rel);
  const stem = stemMatch![1]!;
  const style = rel.startsWith(stem + "/") || rel.includes("/") ? "/" : ".";
  const newStem = target.split("/").filter(Boolean).join(style);
  const rename = (file: string) => {
    const r = relativeToRoutes(project, file);
    if (r !== stem && !r.startsWith(stem + "/") && !r.startsWith(stem + ".")) {
      throw new Error(`moveRoute('${route.id}'): ${file} is under ${route.id} but its name doesn't start with '${stem}', so the model can't tell where it goes. Move it on its own first.`);
    }
    return joinPath(project.config.routesDirectory, newStem + r.slice(stem.length));
  };
  return [route, ...descendants].map((r) => {
    const newFile = rename(r.file);
    const found = routeIdOfFile(relativeToRoutes(project, newFile), n);
    if (!found) throw new Error(`moveRoute('${route.id}'): ${newFile} wouldn't be a route file`);
    return { route: r, newId: found.id, newFile, newLazyFile: r.lazyFile ? rename(r.lazyFile) : null };
  });
}

function sourceFiles(project: Project): string[] {
  const generated = project.config.generatedRouteTree;
  return files
    .list(`${project.dir === "." ? "" : project.dir + "/"}**/*.{ts,tsx,js,jsx,mts,mjs}`)
    .filter((p) => !p.includes("node_modules/") && p !== generated && !/(^|\/)(dist|build|\.output|\.vinxi|\.tanstack)\//.test(p));
}

export interface MoveRouteOptions {
  /** Move only this route, not the routes under it (they keep their ids). */
  only?: boolean;
}

/**
 * Moves a file route, and the routes under it, to `toPath`: the files, the
 * id in each `createFileRoute()`, and every literal `to`/`from`/`getRouteApi()`
 * id in the project that named them. Renamed path params (`$postId` to `$id`)
 * are renamed in `params` objects of links to the moved routes and in
 * destructured `useParams()` results.
 */
export function moveRoute(project: Project, from: string, toPath: string, options: MoveRouteOptions = {}): CommitChange[] {
  const routes = discoverRoutes(project);
  const route = routes.find((r) => r.id === from) ?? routes.find((r) => r.fullPath === from || r.to === from);
  if (!route) throw new Error(`moveRoute('${from}'): no route with that id or path in ${project.dir}`);
  const moves = options.only ? [plan(project, [route], route, toPath)[0]!] : plan(project, routes, route, toPath);
  const changes: CommitChange[] = [];
  const moved = new Set(moves.map((m) => m.route.id));
  for (const m of moves) {
    const why = clash(routes.filter((r) => !moved.has(r.id)), m.newId);
    if (why) throw new Error(`moveRoute('${from}', '${toPath}'): ${why}`);
    if (files.exists(m.newFile) && !moves.some((o) => o.route.file === m.newFile)) throw new Error(`moveRoute('${from}', '${toPath}'): ${m.newFile} exists`);
  }
  const byOldId = new Map(moves.map((m) => [m.route.id, m]));
  const byOldTarget = new Map<string, Move>();
  for (const m of moves) {
    for (const key of [m.route.id, m.route.fullPath, m.route.to]) if (key) byOldTarget.set(key, m);
  }
  const newTarget = (old: string, m: Move) =>
    old === m.route.id ? m.newId : old === m.route.fullPath ? fullPathOfId(m.newId) : toOfId(m.newId);
  for (const m of moves) {
    for (const [file, to] of [[m.route.file, m.newFile], [m.route.lazyFile, m.newLazyFile]] as const) {
      if (!file || !to || file === to) continue;
      changes.push(moveFile(file, to));
      const def = definitionCall(parseFile(file));
      if (def?.idNode && def.idNode.text().slice(1, -1) !== m.newId) changes.push(replaceString(def.idNode, m.newId));
    }
  }
  const renames = new Map<string, Map<string, string>>();
  for (const m of moves) {
    const before = paramsOfId(m.route.id);
    const after = paramsOfId(m.newId);
    if (before.length !== after.length) throw new Error(`moveRoute('${from}', '${toPath}'): ${m.route.id} has params [${before}] and ${m.newId} would have [${after}]; the model only renames params one for one`);
    const map = new Map(before.map((p, i) => [p, after[i]!] as const).filter(([a, b]) => a !== b));
    if (map.size) renames.set(m.newId, map);
  }
  for (const path of sourceFiles(project)) {
    const root = parseFile(path);
    for (const nav of findNavigations(root)) {
      for (const node of [nav.toNode, nav.fromNode]) {
        const literal = stringNode(node);
        const value = literal?.text().slice(1, -1);
        const m = value !== undefined ? byOldTarget.get(value) : undefined;
        if (literal && m && value !== undefined) changes.push(replaceString(literal, newTarget(value, m)));
      }
      const target = nav.to !== null ? byOldTarget.get(nav.to) : undefined;
      const map = target && renames.get(target.newId);
      if (map && nav.paramsNode?.kind() === "object") changes.push(...renameKeys(nav.paramsNode, map));
    }
    for (const read of findRouteReads(root, ["useSearch", "useParams", "useLoaderData", "useLoaderDeps", "useRouteContext", "useMatch"])) {
      const m = read.routeId !== null ? byOldTarget.get(read.routeId) : undefined;
      const literal = stringNode(read.routeNode) ?? (read.routeNode?.kind() === "call_expression" ? stringNode(read.routeNode.field("arguments")?.children().find((c) => c.isNamed())) : null);
      if (m && literal && read.routeId !== null) changes.push(replaceString(literal, newTarget(read.routeId, m)));
      const map = m && renames.get(m.newId);
      if (map && read.hook === "useParams") changes.push(...renameDestructured(read.node, map));
    }
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      // getRouteApi('<id>') not followed by a hook call is still a reference to the id.
      const callee = call.field("function");
      if (callee?.text() !== "getRouteApi" && !callee?.text().endsWith(".getRouteApi")) continue;
      const literal = stringNode(call.field("arguments")?.children().find((c) => c.isNamed()));
      const m = literal ? byOldId.get(literal.text().slice(1, -1)) : undefined;
      if (literal && m && !changes.some((c) => sameEdit(c, literal))) changes.push(replaceString(literal, m.newId));
    }
  }
  return dedupe(changes);
}

function sameEdit(change: CommitChange, node: SgNode): boolean {
  const c = change as unknown as { startPos?: number; endPos?: number };
  return c.startPos === node.range().start.index && c.endPos === node.range().end.index;
}

function dedupe(changes: CommitChange[]): CommitChange[] {
  const seen = new Set<string>();
  return changes.filter((c) => {
    const key = JSON.stringify(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function renameKeys(object: SgNode, map: Map<string, string>): CommitChange[] {
  const out: CommitChange[] = [];
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const key = child.field("key");
      const next = key && map.get(key.kind() === "string" ? key.text().slice(1, -1) : key.text());
      if (key && next) out.push(replace(key, next));
    } else if (child.kind() === "shorthand_property_identifier" && map.has(child.text())) {
      out.push(replace(child, `${map.get(child.text())}: ${child.text()}`));
    }
  }
  return out;
}

/** `const { postId } = Route.useParams()` becomes `const { id: postId } = ...`, so local names stay. */
function renameDestructured(call: SgNode, map: Map<string, string>): CommitChange[] {
  const declarator = call.parent();
  if (declarator?.kind() !== "variable_declarator") return [];
  const pattern = declarator.field("name");
  if (pattern?.kind() !== "object_pattern") return [];
  const out: CommitChange[] = [];
  for (const child of pattern.children()) {
    if (child.kind() === "shorthand_property_identifier_pattern" && map.has(child.text())) {
      out.push(replace(child, `${map.get(child.text())}: ${child.text()}`));
    } else if (child.kind() === "pair_pattern") {
      const key = child.field("key");
      const next = key && map.get(key.text());
      if (key && next) out.push(replace(key, next));
    }
  }
  return out;
}

/** Whether `removeRoute(id)` would work, and why not. */
export function canRemoveRoute(project: Project, id: string): { ok: true } | { ok: false; reason: string } {
  const routes = discoverRoutes(project);
  const route = routes.find((r) => r.id === id);
  if (!route) return { ok: false, reason: `no route '${id}' in ${project.dir}` };
  if (route.kind === "root") return { ok: false, reason: "the root route can't be removed" };
  const child = routes.find((r) => r.parentId === id);
  if (child) return { ok: false, reason: `'${child.id}' (${child.file}) is under it` };
  for (const path of sourceFiles(project)) {
    if (path === route.file || path === route.lazyFile) continue;
    const root = parseFile(path);
    const nav = findNavigations(root).find((n) => n.to === route.to || n.to === route.fullPath || n.to === route.id);
    if (nav) return { ok: false, reason: `${path}:${nav.node.range().start.line + 1} links to it` };
  }
  return { ok: true };
}

/** Deletes a file route (and its `.lazy` file). Throws when routes sit under it or something links to it. */
export function removeRoute(project: Project, id: string): CommitChange[] {
  const check = canRemoveRoute(project, id);
  if (!check.ok) throw new Error(`removeRoute('${id}'): ${check.reason}`);
  const route = discoverRoutes(project).find((r) => r.id === id)!;
  return [deleteFile(route.file), ...(route.lazyFile && route.lazyFile !== route.file ? [deleteFile(route.lazyFile)] : [])];
}

/** Sets one of a route's options to `value` (code): replaces it when present, adds it otherwise. */
export function setRouteOption(definition: RouteDefinition, name: string, value: string): CommitChange[] {
  const where = `${definition.node.getRoot().filename()}:${definition.node.range().start.line + 1}`;
  const options = definition.optionsNode;
  if (!options) throw new Error(`setRouteOption('${name}'): the route at ${where} has no inline options object`);
  const existing = propertyOf(options, name);
  if (existing?.kind() === "pair") return [replace(existing.field("value")!, code(value))];
  if (existing) return [replace(existing, code(`${name}: ${value}`))];
  const last = options.children().filter((c) => c.isNamed() && c.kind() !== "comment").at(-1);
  if (!last) return [replace(options, code(`{ ${name}: ${value} }`))];
  if (!options.text().includes("\n")) return [insertAt(last, last.range().end.index, `, ${name}: ${value}`)];
  // One property per line: add it on its own line, at the last property's indent.
  const indent = " ".repeat(last.range().start.column);
  const property = `${name}: ${value.replaceAll("\n", `\n${indent}`)}`;
  const comma = last.next();
  if (comma?.text() === ",") return [insertAt(comma, comma.range().end.index, `\n${indent}${property},`)];
  return [insertAt(last, last.range().end.index, `,\n${indent}${property}`)];
}

/**
 * Text inserted at `index` of `node`'s file, as an edit that doesn't cover
 * `node` (so edits inside it still apply). `insertAfter()` puts a statement
 * after an object property instead of a list item; see GAPS.md.
 */
function insertAt(node: SgNode, index: number, text: string): CommitChange {
  const edit = node.replace(node.text()) as unknown as { startPos: number; endPos: number; insertedText: string };
  edit.startPos = index;
  edit.endPos = index;
  edit.insertedText = text;
  return edit as unknown as CommitChange;
}

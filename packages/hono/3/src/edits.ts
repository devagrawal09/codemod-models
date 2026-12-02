import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, insertAfter, remove, replace, type Value } from "codemod/ast-edit";
import { appOf, findMiddleware, findMounts, findRoutes, METHODS, type App, type Middleware, type Mount, type Route } from "./app.ts";
import { args, unwrap, where } from "./bindings.ts";

export type Change = Edit;

function quote(node: SgNode | null, text: string): string {
  const q = node?.text()[0];
  const mark = q === "'" || q === "`" ? q : '"';
  return `${mark}${text.replace(new RegExp(mark === "`" ? "[`$]" : mark, "g"), (m) => `\\${m}`)}${mark}`;
}

/** Change the path a route, `use()` or `route()` call registers. Throws when it has no path argument or several. */
export function setPath(record: Route | Middleware | Mount, path: string): Change[] {
  if (!record.pathNode) throw new Error(`${where(record.node)}: this call has no path argument of its own (Hono reuses the app's last path); add one first`);
  const node = unwrap(record.pathNode)!;
  if (node.is("array")) throw new Error(`${where(record.node)}: this call registers several paths; change the array instead`);
  return [replace(node, code(quote(node, path)))];
}

/** The chained call that reuses `call`'s path (it has no path argument of its own), or null. */
function inheritsPathFrom(call: SgNode): SgNode | null {
  const member = call.parent();
  const next = member?.is("member_expression") && member.field("object")?.key() === call.key() ? member.parent() : null;
  if (!next?.is("call_expression")) return null;
  const route = findRoutes(next).find((r) => r.node.key() === next.key());
  return route && !route.pathNode ? next : null;
}

/**
 * Remove a route, `use()` or `route()` call: its statement, or its link in a
 * chain. Throws when the next call in the chain reuses this call's path.
 */
export function removeRoute(record: Route | Middleware | Mount): Change[] {
  const call = record.node;
  const heir = inheritsPathFrom(call);
  if (heir) throw new Error(`${where(heir)}: this call reuses the path of the call being removed; give it a path first`);
  const receiver = call.field("function")?.field("object");
  if (!receiver) throw new Error(`${where(call)}: can't find what this call is chained on`);
  const chained = unwrap(receiver)?.is("call_expression");
  const statement = call.parent();
  if (!chained && statement?.is("expression_statement")) return [remove(statement)];
  return [replace(call, receiver)];
}

/** The statement after which a call on `app` can go: the last top-level statement that calls it, else its declaration. */
function anchorOf(app: App): SgNode {
  if (!app.nameNode) throw new Error(`${where(app.node)}: the app has no name to add calls to; declare it with const`);
  const program = app.node.getRoot().root();
  const declaration = [app.nameNode, ...app.nameNode.ancestors()].find((a) => a.parent()?.key() === program.key());
  if (!declaration) throw new Error(`${where(app.node)}: the app is not declared at the top level of its file`);
  let anchor = declaration;
  const calls = [...findRoutes(program), ...findMiddleware(program), ...findMounts(program)].filter((r) => r.appNode?.key() === app.node.key());
  for (const r of calls) {
    const top = [r.node, ...r.node.ancestors()].find((a) => a.parent()?.key() === program.key());
    if (top && top.range().start.index > anchor.range().start.index) anchor = top;
  }
  return anchor;
}

function appArg(app: App | SgNode): App {
  if ("getRoot" in app) {
    const found = appOf(app);
    if (!found) throw new Error(`${where(app)}: not a Hono app`);
    return found;
  }
  return app;
}

/**
 * Add `app.<method>(path, handler)` after the app's last call in its file.
 * `method` is one of `get`, `post`, `put`, `delete`, `options`, `patch`,
 * `all`, or an upper-case custom method (written with `on()`).
 */
export function addRoute(app: App | SgNode, route: { method: string; path: string; handler: Value }): Change[] {
  const record = appArg(app);
  const anchor = anchorOf(record);
  const name = record.nameNode!.text();
  const lower = route.method.toLowerCase();
  const template = [...METHODS, "all"].includes(lower as (typeof METHODS)[number])
    ? `${name}.${lower}(${quote(null, route.path)}, $HANDLER);`
    : `${name}.on(${quote(null, route.method.toUpperCase())}, ${quote(null, route.path)}, $HANDLER);`;
  return [insertAfter(anchor, code(template, { HANDLER: route.handler }))];
}

/**
 * Add `app.use(path, handler)` (`"*"` by default) so it runs before the app's routes: chained
 * right after `new Hono()` (and its `basePath`) when the app's routes are
 * chained onto it, else as a statement right after its declaration.
 */
export function addMiddleware(app: App | SgNode, middleware: { path?: string; handler: Value }): Change[] {
  const record = appArg(app);
  // Hono 3's use() without a path runs only at the app's current path, so every path is written out.
  const pathArg = `${quote(null, middleware.path ?? "*")}, `;
  // The end of `new Hono()` and the basePath calls chained right onto it.
  let head = record.node;
  for (;;) {
    const member = head.parent();
    const call = member?.is("member_expression") ? member.parent() : null;
    if (!call?.is("call_expression") || member!.field("property")?.text() !== "basePath") break;
    head = call;
  }
  const member = head.parent();
  const chained = !!member?.is("member_expression") && member.field("object")?.key() === head.key();
  if (chained) {
    const heir = inheritsPathFrom(head);
    if (heir) throw new Error(`${where(heir)}: this call reuses the app's current path, which use() would change; give it a path first`);
    return [replace(head, code(`$HEAD.use(${pathArg}$HANDLER)`, { HEAD: head, HANDLER: middleware.handler }))];
  }
  if (!record.nameNode) throw new Error(`${where(record.node)}: the app has no name to add middleware to; declare it with const`);
  const program = record.node.getRoot().root();
  const declaration = [record.nameNode, ...record.nameNode.ancestors()].find((a) => a.parent()?.key() === program.key());
  if (!declaration) throw new Error(`${where(record.node)}: the app is not declared at the top level of its file`);
  return [insertAfter(declaration, code(`${record.nameNode.text()}.use(${pathArg}$HANDLER);`, { HANDLER: middleware.handler }))];
}

/**
 * Mount an app another module exports: `app.route(path, sub)`, importing it
 * (`name` is the export name, `"default"` by default).
 */
export function addMount(app: App | SgNode, mount: { path: string; from: string; name?: string; local?: string }): Change[] {
  const record = appArg(app);
  const anchor = anchorOf(record);
  const exported = mount.name ?? "default";
  const request = exported === "default" ? { from: mount.from, default: mount.local ?? "subApp" } : { from: mount.from, name: exported };
  const { name, edit } = ensureImport(record.node, request);
  const call = insertAfter(anchor, code(`${record.nameNode!.text()}.route(${quote(null, mount.path)}, ${name});`));
  return edit ? [edit, call] : [call];
}

export { args };

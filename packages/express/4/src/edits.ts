import { code, ensureImport, freshName, insertAfter, insertBefore, remove, replace } from "codemod/ast-edit";
import { type FileChange } from "codemod/files";
import type { Edit, SgNode } from "codemod/ast-grep";
import { args, requiredModule, where } from "./bindings.ts";
import { findMiddleware, findMounts, findRoutes, METHODS, type App, type Middleware, type Mount, type Route } from "./app.ts";
import { parsePath } from "./paths.ts";

export type Change = Edit | FileChange;

/** Quote a string the way the file's other strings are quoted. */
function quote(near: SgNode, text: string): string {
  const program = near.getRoot().root();
  const sample = (near.is("string") ? near : program.find({ rule: { kind: "string" } }))?.text()[0];
  const q = sample === "'" ? "'" : '"';
  return q + text.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), `\\${q}`) + q;
}

/**
 * Change a route's, `use()`'s or mount's path. Throws when `path` doesn't
 * parse as an Express 4 path, or the call has no path to change (a
 * `use(fn)` gets one inserted).
 */
export function setPath(record: Route | Middleware | Mount, path: string): Change[] {
  parsePath(path); // Express 4 accepts any string; parsing documents the intent.
  const literal = quote(record.pathNode ?? record.node, path);
  if (record.pathNode) return [replace(record.pathNode, code(literal))];
  if ("method" in record) throw new Error(`${where(record.node)}: this route has no path argument to change`);
  const [first] = args(record.node);
  if (!first) throw new Error(`${where(record.node)}: use() with no arguments`);
  return [insertBefore(first, code(literal))];
}

/** Remove a route, `use()` or mount call: its statement, or its link in a chain. */
export function removeRoute(record: Route | Middleware | Mount): Change[] {
  const call = record.node;
  const member = call.field("function");
  const receiver = member?.field("object");
  const statement = call.parent();
  if (statement?.is("expression_statement")) {
    if (receiver?.is("call_expression")) return [replace(call, receiver)];
    return [remove(statement)];
  }
  if (receiver) return [replace(call, receiver)];
  throw new Error(`${where(call)}: can't remove this call from where it is`);
}

/** The last top-level statement that registers on `app` (or declares it), to add after. */
function lastRegistration(app: App): SgNode {
  const program = app.node.getRoot().root();
  const mine = (r: { appNode: SgNode | null }) => r.appNode?.key() === app.node.key();
  const calls = [...findRoutes(program).filter(mine), ...findMiddleware(program).filter(mine), ...findMounts(program).filter(mine)].map((r) => r.node);
  const statements = [app.node, ...calls]
    .map((n) => [n, ...n.ancestors()].find((a) => a.parent()?.is("program")))
    .filter((n): n is SgNode => !!n)
    .sort((a, b) => a.range().start.index - b.range().start.index);
  return statements.at(-1)!;
}

function appName(app: App): string {
  if (!app.nameNode) throw new Error(`${where(app.node)}: this ${app.kind} has no name to register on`);
  return app.nameNode.text();
}

/** Add a route after the app's last registration: `app.<method>(path, handler)`. Throws on an unknown method. */
export function addRoute(app: App, method: string, path: string, handler: string): Change[] {
  const lower = method.toLowerCase();
  if (lower !== "all" && !(METHODS as readonly string[]).includes(lower)) throw new Error(`addRoute(): Express 4 has no \`${method}\` route method`);
  const call = `${appName(app)}${/^[a-z]+$/.test(lower) ? `.${lower}` : `[${quote(app.node, lower)}]`}(${quote(app.node, path)}, ${handler});`;
  return [insertAfter(lastRegistration(app), code(call))];
}

/** Add middleware that runs before the app's routes: `app.use([path, ]handler)` right after it is created. */
export function addMiddleware(app: App, handler: string, path?: string): Change[] {
  const statement = [app.node, ...app.node.ancestors()].find((a) => a.parent()?.is("program"));
  if (!statement) throw new Error(`${where(app.node)}: the ${app.kind} is not created at the top level`);
  const call = `${appName(app)}.use(${path ? `${quote(app.node, path)}, ` : ""}${handler});`;
  return [insertAfter(statement, code(call))];
}

/** Whether the file loads modules with `require()` (and no `import` statements). */
export function isCommonJs(node: SgNode): boolean {
  const program = node.getRoot().root();
  if (program.find({ rule: { kind: "import_statement" } })) return false;
  return !!program.find({ rule: { pattern: "require($M)" } }) || /\.cjs$/.test(node.getRoot().filename());
}

/**
 * The local name for `module`'s default export (or its `name` export) in
 * `node`'s file, adding a `require()` in CommonJS files and an import
 * otherwise.
 */
export function ensureModule(node: SgNode, module: string, local: string, name?: string): { name: string; edits: Change[] } {
  const program = node.getRoot().root();
  if (!isCommonJs(node)) {
    const { name: got, edit } = ensureImport(node, name ? { from: module, name } : { from: module, default: local });
    return { name: got, edits: edit ? [edit] : [] };
  }
  for (const declarator of program.findAll({ rule: { kind: "variable_declarator" } })) {
    const value = declarator.field("value");
    const id = declarator.field("name");
    if (!id?.is("identifier") || !value) continue;
    if (!name && requiredModule(value) === module) return { name: id.text(), edits: [] };
    if (name && value.is("member_expression") && requiredModule(value.field("object")) === module && value.field("property")?.text() === name) return { name: id.text(), edits: [] };
  }
  const fresh = freshName(node, local);
  const requires = program.children().filter((s) => (s.is("lexical_declaration") || s.is("variable_declaration")) && s.find({ rule: { pattern: "require($M)" } }));
  const keyword = requires[0]?.text().split(/\s/)[0] ?? "const";
  const statement = code(`${keyword} ${fresh} = require(${quote(node, module)})${name ? `.${name}` : ""};`);
  const anchor = requires.at(-1);
  const first = program.children().find((c) => c.isNamed() && !c.is("comment") && !(c.is("expression_statement") && /^['"]use strict['"]/.test(c.text())));
  return { name: fresh, edits: [anchor ? insertAfter(anchor, statement) : first ? insertBefore(first, statement) : insertAfter(program.children().at(-1)!, statement)] };
}

/** Mount a router another module exports on `app` at `path`, requiring or importing it (`app.use("/users", require("./users"))` style). */
export function addMount(app: App, path: string, module: string, local: string): Change[] {
  const { name, edits } = ensureModule(app.node, module, local);
  return [...edits, insertAfter(lastRegistration(app), code(`${appName(app)}.use(${quote(app.node, path)}, ${name});`))];
}

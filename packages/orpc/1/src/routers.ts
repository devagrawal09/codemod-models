import { parse, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { files } from "codemod/files";
import { apiNamed } from "./bindings.ts";
import { chainOf, lastStep } from "./builders.ts";
import { procedureAt, type Procedure } from "./procedures.ts";
import { argumentsOf, constValueOf, isName, functionOf, languageOf, propertiesOf, returnedExpression, stringValue, unwrap } from "./syntax.ts";

export type EntryKind = "procedure" | "router" | "lazy" | "unknown";

/** One key of a router object. */
export interface RouterEntry {
  /** The pair (or shorthand) in the object. */
  node: SgNode;
  key: string;
  keyNode: SgNode;
  /** The value as written. */
  valueNode: SgNode;
  kind: EntryKind;
}

/** A router: an object literal whose values are procedures, routers or lazy routers. */
export interface Router {
  node: SgNode;
  /** The const it is assigned to (through `os.router(...)` and wrappers), if any. */
  nameNode: SgNode | null;
  entries: RouterEntry[];
}

/** A procedure reached from a router, with its key path. */
export interface RouterProcedure {
  path: string[];
  procedure: Procedure;
  /** The router key naming it, in whichever file holds that router. */
  keyNode: SgNode;
}

const MAX_DEPTH = 16;

/** The procedure an entry value is: written in place, or a const holding one (any file). */
export function procedureValueOf(expr: SgNode, depth = 0): Procedure | null {
  const node = unwrap(expr);
  if (node.kind() === "call_expression") return procedureAt(node);
  if (isName(node) && depth < MAX_DEPTH) {
    const value = constValueOf(node);
    return value ? procedureValueOf(value, depth + 1) : null;
  }
  return null;
}

/** The function call a lazy router loads (`os.lazy(() => import("./x"))`, `lazy(...)`), as the import specifier. */
export function lazySpecifierOf(expr: SgNode): string | null {
  const node = unwrap(expr);
  if (node.kind() !== "call_expression") return null;
  const callee = node.field("function");
  const isLazy = apiNamed(callee, "lazy") || (callee?.kind() === "member_expression" && callee.field("property")?.text() === "lazy" && chainOf(callee.field("object")));
  if (!isLazy) return null;
  const loader = argumentsOf(node)[0];
  const returned = loader ? returnedExpression(unwrap(loader)) : null;
  const imported = returned?.kind() === "await_expression" ? unwrap(returned.children().at(-1)!) : returned;
  if (imported?.kind() !== "call_expression" || imported.field("function")?.kind() !== "import") return null;
  return stringValue(argumentsOf(imported)[0]);
}

/** The router object an expression is, through consts, `.router(...)`, identity wrappers and spreads, in any file. */
export function routerObjectOf(expr: SgNode | null | undefined, depth = 0): SgNode | null {
  if (!expr || depth > MAX_DEPTH) return null;
  const node = unwrap(expr);
  if (node.kind() === "object") return isRouterObject(node, depth) ? node : null;
  if (isName(node)) return routerObjectOf(constValueOf(node), depth + 1);
  if (node.kind() !== "call_expression") return null;
  const callee = node.field("function");
  const args = argumentsOf(node);
  if (callee?.kind() === "member_expression" && callee.field("property")?.text() === "router") {
    const chain = chainOf(node);
    if (chain && lastStep(chain, "router")?.node.equals(node)) return routerObjectOf(args[0], depth + 1);
  }
  const fn = callee ? functionOf(callee) : null;
  const returned = fn ? returnedExpression(fn) : null;
  if (fn && returned?.kind() === "identifier") {
    const params = fn.field("parameters")?.children().filter((c) => c.isNamed()) ?? [];
    const index = params.findIndex((p) => (p.field("pattern") ?? p).text() === returned.text() || p.text() === returned.text());
    if (index >= 0) return routerObjectOf(args[index], depth + 1);
  }
  return null;
}

/** The kind of a router entry's value. */
export function entryKindOf(value: SgNode, depth = 0): EntryKind {
  if (procedureValueOf(value, depth)) return "procedure";
  if (lazySpecifierOf(value)) return "lazy";
  if (depth < MAX_DEPTH && routerObjectOf(value, depth + 1)) return "router";
  return "unknown";
}

function isRouterObject(object: SgNode, depth: number): boolean {
  const props = propertiesOf(object);
  return props.length > 0 && props.some((p) => p.node.kind() !== "method_definition" && entryKindOf(p.value, depth) !== "unknown");
}

function nameOf(object: SgNode): SgNode | null {
  for (const n of object.ancestors()) {
    if (n.kind() === "variable_declarator") return n.field("name");
    if (n.kind() === "pair" || n.kind() === "statement_block" || n.kind() === "program") return null;
  }
  return null;
}

function routerRecord(object: SgNode): Router {
  return {
    node: object,
    nameNode: nameOf(object),
    entries: propertiesOf(object)
      .filter((p) => p.node.kind() !== "method_definition")
      .map((p) => ({ node: p.node, key: p.key, keyNode: p.node.field("key") ?? p.node, valueNode: p.value, kind: entryKindOf(p.value) })),
  };
}

/** Every router in `node`'s subtree, outermost only (a router's own sub-routers are its entries). */
export function findRouters(node: SgNode): Router[] {
  const out: Router[] = [];
  for (const object of node.findAll({ rule: { kind: "object" } })) {
    if (out.some((r) => r.node.range().start.index <= object.range().start.index && r.node.range().end.index >= object.range().end.index)) continue;
    if (isRouterObject(object, 0)) out.push(routerRecord(object));
  }
  return out;
}

/** The router an expression is or names, or null. */
export function routerOf(expr: SgNode): Router | null {
  const object = routerObjectOf(expr);
  return object ? routerRecord(object) : null;
}

/** The router a lazy entry loads: the default export of the module it imports. */
export function lazyRouterOf(value: SgNode): SgNode | null {
  const specifier = lazySpecifierOf(value);
  if (!specifier) return null;
  let path: string | null = null;
  try {
    path = symbols(languageOf(value.getRoot().filename())).resolveModule(value, specifier);
  } catch {
    return null;
  }
  if (!path) return null;
  const root = parse({ text: files.read(path), path }).root();
  const exported = root.find({ rule: { kind: "export_statement", regex: "^export\\s+default" } });
  const expr = exported?.children().filter((c) => c.isNamed() && c.kind() !== "comment").at(-1);
  return expr ? routerObjectOf(expr) : null;
}

/** Every procedure a router reaches, with its key path, through sub-routers and lazy routers in any file. */
export function proceduresOf(router: Router | SgNode, prefix: string[] = [], depth = 0): RouterProcedure[] {
  const record = "entries" in router ? router : routerOf(router);
  if (!record || depth > MAX_DEPTH) return [];
  const out: RouterProcedure[] = [];
  for (const entry of record.entries) {
    const path = [...prefix, entry.key];
    if (entry.kind === "procedure") {
      const procedure = procedureValueOf(entry.valueNode);
      if (procedure) out.push({ path, procedure, keyNode: entry.keyNode });
    } else if (entry.kind === "router") {
      out.push(...proceduresOf(routerObjectOf(entry.valueNode)!, path, depth + 1));
    } else if (entry.kind === "lazy") {
      const lazy = lazyRouterOf(entry.valueNode);
      if (lazy) out.push(...proceduresOf(lazy, path, depth + 1));
    }
  }
  return out;
}

/** The router entry at a key path (a procedure's or a sub-router's), with the object holding it. */
export function entryAt(router: Router | SgNode, path: readonly string[]): RouterEntry | null {
  let record: Router | null = "entries" in router ? router : routerOf(router);
  for (let i = 0; record && i < path.length; i++) {
    const entry: RouterEntry | undefined = record.entries.find((e) => e.key === path[i]);
    if (!entry) return null;
    if (i === path.length - 1) return entry;
    const next = entry.kind === "lazy" ? lazyRouterOf(entry.valueNode) : routerObjectOf(entry.valueNode);
    record = next ? routerRecord(next) : null;
  }
  return null;
}

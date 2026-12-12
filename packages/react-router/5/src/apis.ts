// Which nodes are React Router's: through their import binding, never by bare name.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { stringValue, unwrap } from "./ast.ts";

/** Modules React Router 5 exports its APIs from. */
const MODULES = new Set(["react-router", "react-router-dom", "react-router-native"]);

export function isRouterModule(specifier: string): boolean {
  return MODULES.has(specifier);
}

/** Whether a file's text names one of the modules, a cheap filter before parsing it. */
export function mentionsRouterModule(text: string): boolean {
  for (const module of MODULES) if (text.includes(module)) return true;
  return false;
}

/** A React Router export a node refers to. */
export interface Api {
  /** The export's name in its module: `Switch`, `useHistory`, `withRouter`. */
  name: string;
  /** The module it comes from: `react-router-dom`, `react-router`. */
  module: string;
}

/** One named import of a React Router module. */
export interface Import {
  /** The export's name: `Switch`. */
  name: string;
  /** The local binding: `S` in `Switch as S`, else the name. */
  local: string;
  module: string;
  /** The `import_specifier`. */
  specifierNode: SgNode;
  /** The local binding's identifier. */
  localNode: SgNode;
  /** The `import_statement`. */
  statementNode: SgNode;
  /** `import type { ... }` or `{ type X }`. */
  typeOnly: boolean;
}

/** A React Router binding the model can't follow by name: a namespace import, a default import, `require()` or a re-export. */
export interface OpaqueBinding {
  node: SgNode;
  kind: "namespace" | "default" | "require" | "reexport";
  module: string;
}

const cache = new Map<string, Api | null>();

/**
 * The React Router export an identifier, member expression (`RR.Switch`) or
 * JSX tag name refers to, or null. Follows aliases (`Switch as S`),
 * namespace imports, and re-exports through workspace barrels. A local
 * that shadows an import (`function App(Switch)`) is not React Router's.
 */
export function apiOf(node: SgNode | null): Api | null {
  const target = unwrap(node);
  if (!target) return null;
  const kind = target.kind();
  if (kind === "member_expression" || kind === "nested_identifier" || kind === "jsx_namespace_name") {
    const object = target.field("object") ?? target.child(0);
    const prop = target.field("property") ?? target.children().filter((c) => c.isNamed()).at(-1);
    if (!object || !prop) return null;
    const ns = namespaceModule(object);
    return ns ? { name: prop.text(), module: ns } : null;
  }
  if (kind !== "identifier" && kind !== "type_identifier") return null;
  const key = target.key();
  if (cache.has(key)) return cache.get(key)!;
  const api = resolveBinding(target);
  cache.set(key, api);
  return api;
}

/** Whether `node` refers to one of `names` from React Router. */
export function isApi(node: SgNode | null, ...names: string[]): boolean {
  const api = apiOf(node);
  return !!api && names.includes(api.name);
}

/** A call's React Router export (`useHistory()`, `RR.matchPath(...)`), or null. */
export function calleeApi(call: SgNode): Api | null {
  if (call.kind() !== "call_expression") return null;
  return apiOf(call.field("function"));
}

/** The named imports of React Router modules in `root`'s file. */
export function findImportsIn(root: SgNode): Import[] {
  const out: Import[] = [];
  for (const statement of root.getRoot().root().children()) {
    if (statement.kind() !== "import_statement") continue;
    const module = stringValue(statement.field("source"));
    if (!module || !isRouterModule(module)) continue;
    const typeStatement = statement.children().some((c) => c.kind() === "type");
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name");
      const local = spec.field("alias") ?? name;
      if (!name || !local) continue;
      out.push({
        name: name.text(),
        local: local.text(),
        module,
        specifierNode: spec,
        localNode: local,
        statementNode: statement,
        typeOnly: typeStatement || spec.children().some((c) => c.kind() === "type"),
      });
    }
  }
  return out;
}

/** Namespace and default imports, `require()`s and re-exports of React Router modules in `root`'s file. */
export function findOpaqueBindingsIn(root: SgNode): OpaqueBinding[] {
  const file = root.getRoot().root();
  const out: OpaqueBinding[] = [];
  for (const statement of file.children()) {
    const module = stringValue(statement.field("source"));
    if (!module || !isRouterModule(module)) continue;
    if (statement.kind() === "export_statement") out.push({ node: statement, kind: "reexport", module });
    else if (statement.kind() === "import_statement") {
      if (statement.find({ rule: { kind: "namespace_import" } })) out.push({ node: statement, kind: "namespace", module });
      const clause = statement.find({ rule: { kind: "import_clause" } });
      if (clause?.children().some((c) => c.kind() === "identifier")) out.push({ node: statement, kind: "default", module });
    }
  }
  for (const call of file.findAll({ rule: { kind: "call_expression", has: { field: "function", regex: "^require$" } } })) {
    const module = stringValue(call.field("arguments")?.children().find((c) => c.isNamed()) ?? null);
    if (module && isRouterModule(module)) out.push({ node: call, kind: "require", module });
  }
  return out;
}

function resolveBinding(identifier: SgNode): Api | null {
  const definition = symbols("tsx").definition.get(identifier)?.[0];
  const declaration = definition?.node ?? null;
  if (!declaration) return null;
  return importedApi(declaration);
}

/** The export an import (or re-export) binding brings in from a React Router module. */
function importedApi(declaration: SgNode): Api | null {
  const statement = String(declaration.kind()).endsWith("_statement")
    ? declaration
    : declaration.ancestors().find((a) => a.kind() === "import_statement" || a.kind() === "export_statement");
  if (!statement) return null;
  const module = stringValue(statement.field("source"));
  if (!module || !isRouterModule(module)) return null;
  const spec =
    declaration.kind() === "import_specifier" || declaration.kind() === "export_specifier"
      ? declaration
      : declaration.ancestors().find((a) => a.kind() === "import_specifier" || a.kind() === "export_specifier");
  if (spec) return { name: spec.field("name")!.text(), module };
  return null;
}

/** The React Router module a namespace binding (`import * as RR from "react-router"`) imports, or null. */
function namespaceModule(object: SgNode): string | null {
  if (object.kind() !== "identifier") return null;
  const definition = symbols("tsx").definition.get(object)?.[0]?.node;
  if (!definition) return null;
  const ns =
    definition.kind() === "namespace_import"
      ? definition
      : definition.ancestors().find((a) => a.kind() === "namespace_import") ?? definition.find({ rule: { kind: "namespace_import" } });
  if (!ns) return null;
  const statement = ns.ancestors().find((a) => a.kind() === "import_statement");
  const module = stringValue(statement?.field("source"));
  return module && isRouterModule(module) ? module : null;
}

/** Every use of a variable, its declaration left out. */
export function usesOf(name: SgNode): SgNode[] {
  const refs = symbols("tsx").references.get(name) ?? [];
  return refs.map((r) => r.node).filter((n) => !(n.range().start.index === name.range().start.index && sameFile(n, name)));
}

export function sameFile(a: SgNode, b: SgNode): boolean {
  return a.getRoot().filename() === b.getRoot().filename();
}

/** Whether `inner` lies inside `outer` (or is it), across separately parsed roots of one file. */
export function within(inner: SgNode, outer: SgNode): boolean {
  if (!sameFile(inner, outer)) return false;
  const a = inner.range();
  const b = outer.range();
  return a.start.index >= b.start.index && a.end.index <= b.end.index;
}

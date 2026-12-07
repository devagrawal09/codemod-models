// Which nodes are React Router's: through their import binding, never by bare name.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { stringValue, unwrap } from "./ast.ts";

/** Modules React Router 7 exports its APIs from; `react-router-dom` 7 re-exports `react-router`. */
const MODULES = new Set([
  "react-router",
  "react-router-dom",
  "@react-router/dev/routes",
  "@react-router/fs-routes",
  "@react-router/node",
  "@react-router/cloudflare",
  "@react-router/architect",
]);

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
  /** The export's name in its module: `Link`, `useNavigate`, `route`. */
  name: string;
  /** The module it comes from: `react-router`, `@react-router/dev/routes`. */
  module: string;
}

const cache = new Map<string, Api | null>();

/**
 * The React Router export an identifier, member expression (`RR.Link`) or
 * JSX tag name refers to, or null. Follows aliases (`Link as L`), namespace
 * imports, and re-exports through workspace barrels.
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

/** A call's React Router export (`redirect("/")`, `RR.href(...)`), or null. */
export function calleeApi(call: SgNode): Api | null {
  if (call.kind() !== "call_expression") return null;
  return apiOf(call.field("function"));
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
  if (declaration.kind() === "namespace_import" || declaration.parent()?.kind() === "namespace_import") return null;
  // `import Router from "react-router"` has no default export to speak of.
  return null;
}

/** The React Router module a namespace binding (`import * as RR from "react-router"`) imports, or null. */
function namespaceModule(object: SgNode): string | null {
  if (object.kind() !== "identifier") return null;
  const definition = symbols("tsx").definition.get(object)?.[0]?.node;
  if (!definition) return null;
  // The definition is the namespace import, its name, or the import clause holding it (`* as RR`).
  const ns =
    definition.kind() === "namespace_import"
      ? definition
      : definition.ancestors().find((a) => a.kind() === "namespace_import") ?? definition.find({ rule: { kind: "namespace_import" } });
  if (!ns) return null;
  const statement = ns.ancestors().find((a) => a.kind() === "import_statement");
  const module = stringValue(statement?.field("source"));
  return module && isRouterModule(module) ? module : null;
}

/**
 * The variable a call's result is bound to (`const navigate = useNavigate()`),
 * as its name node, or null when the result isn't kept in a plain variable.
 */
export function boundName(call: SgNode): SgNode | null {
  const parent = call.parent();
  if (parent?.kind() === "variable_declarator" && parent.field("value")?.equals(call)) {
    const name = parent.field("name");
    return name?.kind() === "identifier" ? name : null;
  }
  return null;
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

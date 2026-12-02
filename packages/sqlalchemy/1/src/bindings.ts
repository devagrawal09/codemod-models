// Which names in a file are SQLAlchemy's: imports, aliases, attribute paths,
// and names a workspace module re-exports.
import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/ast-grep";
import { MODULES } from "./modules.ts";
import { fileOf, perFile, rootOf } from "./syntax.ts";

/** A reference to a SQLAlchemy API. */
export interface ApiRef {
  /** The expression that names it (`Column`, `sa.Column`, `orm.relationship`). */
  node: SgNode;
  /** Its name in its module: `Column`, `relationship`, `func.count`, `UUID`. */
  name: string;
  /** The module it is named from: `sqlalchemy`, `sqlalchemy.orm`, `sqlalchemy.dialects.postgresql`. */
  module: string;
  /** The whole dotted path: `sqlalchemy.orm.relationship`. */
  path: string;
}

interface Imports {
  /** Local name → dotted path it binds (`sa` → `sqlalchemy`, `S` → `sqlalchemy.orm.Session`). */
  names: Map<string, string>;
  /** Modules imported with `from m import *`. */
  wildcards: string[];
  /** Local names bound to modules of the workspace (anything not sqlalchemy), for re-exports. */
  others: Map<string, { module: string; name: string | null; relative: boolean }>;
}

const SQLALCHEMY = /^sqlalchemy(\.|$)/;

/** The import bindings of a file. */
export const importsOf = perFile<Imports>((root) => {
  const imports: Imports = { names: new Map(), wildcards: [], others: new Map() };
  for (const stmt of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "import_from_statement" }] } })) {
    if (stmt.is("import_statement")) {
      for (const item of stmt.children()) {
        if (item.is("dotted_name")) {
          const dotted = item.text();
          const head = dotted.split(".")[0]!;
          if (SQLALCHEMY.test(dotted)) imports.names.set(head, head);
          else imports.others.set(head, { module: head, name: null, relative: false });
        } else if (item.is("aliased_import")) {
          const dotted = item.field("name")?.text() ?? "";
          const alias = item.field("alias")?.text();
          if (!alias) continue;
          if (SQLALCHEMY.test(dotted)) imports.names.set(alias, dotted);
          else imports.others.set(alias, { module: dotted, name: null, relative: false });
        }
      }
      continue;
    }
    const moduleNode = stmt.field("module_name");
    const module = moduleNode?.text() ?? "";
    const relative = !!moduleNode?.is("relative_import");
    if (stmt.children().some((c) => c.is("wildcard_import"))) {
      if (SQLALCHEMY.test(module)) imports.wildcards.push(module);
      continue;
    }
    for (const item of stmt.children()) {
      if (moduleNode && item.id() === moduleNode.id()) continue;
      let name: string | undefined;
      let local: string | undefined;
      if (item.is("dotted_name")) name = local = item.text();
      else if (item.is("aliased_import")) {
        name = item.field("name")?.text();
        local = item.field("alias")?.text();
      }
      if (!name || !local) continue;
      if (!relative && SQLALCHEMY.test(module)) imports.names.set(local, `${module}.${name}`);
      else imports.others.set(local, { module, name, relative });
    }
  }
  return imports;
});

/** Split a dotted path into its module (the longest one SQLAlchemy has) and the name in it. */
export function splitPath(path: string): { module: string; name: string } {
  const parts = path.split(".");
  for (let i = parts.length - 1; i >= 1; i--) {
    const module = parts.slice(0, i).join(".");
    if (MODULES.has(module) || parts.slice(1, i).some((p) => p.startsWith("_"))) {
      return { module, name: parts.slice(i).join(".") };
    }
  }
  return { module: path, name: "" };
}

/** The dotted SQLAlchemy path an identifier or attribute chain names in its file, or null. */
function pathOf(node: SgNode, depth = 0): string | null {
  if (node.is("attribute")) {
    const object = node.field("object");
    const attr = node.field("attribute")?.text();
    if (!object || !attr) return null;
    const base = pathOf(object, depth);
    return base ? `${base}.${attr}` : null;
  }
  if (!node.is("identifier")) return null;
  const name = node.text();
  const imports = importsOf(node);
  const bound = imports.names.get(name);
  if (bound) return bound;
  if (imports.others.has(name)) return depth < 4 ? reexported(node, depth) : null;
  for (const module of imports.wildcards) {
    // `from sqlalchemy import *`: any name the file doesn't bind itself.
    if (!locallyBound(node)) return `${module}.${name}`;
  }
  return null;
}

/** Whether the file assigns or defines `name` at module level. */
const moduleNames = perFile<Set<string>>((root) => {
  const names = new Set<string>();
  for (const child of root.children()) {
    const stmt = child.is("expression_statement") ? child.children()[0] : child;
    if (stmt?.is("assignment")) {
      const left = stmt.field("left");
      if (left?.is("identifier")) names.add(left.text());
    } else if (stmt?.is("function_definition") || stmt?.is("class_definition")) {
      const n = stmt.field("name")?.text();
      if (n) names.add(n);
    }
  }
  return names;
});

function locallyBound(node: SgNode): boolean {
  return moduleNames(node).has(node.text());
}

/** A name imported from a workspace module that itself imports it from SQLAlchemy (`from .db import Column`). */
function reexported(node: SgNode, depth: number): string | null {
  let defs: ReturnType<ReturnType<typeof symbols>["definition"]["get"]>;
  try {
    defs = symbols("python").definition.get(node);
  } catch {
    return null;
  }
  const def = defs?.[0];
  if (!def) return null;
  const target = def.nameNode ?? def.node;
  if (!target.is("identifier") || fileOf(target) === fileOf(node) && target.range().start.index === node.range().start.index) return null;
  // Landed on an import in the other file: read that file's binding.
  const inImport = target.ancestors().some((a) => a.is("import_from_statement") || a.is("import_statement"));
  if (inImport) return importsOf(target).names.get(target.text()) ?? null;
  // Landed on `X = sa.Column`-style aliasing.
  const parent = target.parent();
  if (parent?.is("assignment") && parent.field("left")?.id() === target.id()) {
    const right = parent.field("right");
    if (right && (right.is("identifier") || right.is("attribute"))) return pathOf(right, depth + 1);
  }
  return null;
}

/** The SQLAlchemy API an expression names (through imports, aliases and re-exports), or null. */
export function apiOf(node: SgNode | null | undefined): ApiRef | null {
  if (!node || !(node.is("identifier") || node.is("attribute"))) return null;
  const path = pathOf(node);
  if (!path || !SQLALCHEMY.test(path)) return null;
  const { module, name } = splitPath(path);
  return { node, name, module, path };
}

/** Whether `node` names one of `names` (a name in its module: `Column`, `relationship`). */
export function isApi(node: SgNode | null | undefined, names: string | readonly string[]): boolean {
  const api = apiOf(node);
  if (!api) return false;
  return typeof names === "string" ? api.name === names : names.includes(api.name);
}

/** The API a call calls (`Column(...)`, `sa.orm.relationship(...)`), or null. */
export function calleeOf(call: SgNode): ApiRef | null {
  return call.is("call") ? apiOf(call.field("function")) : null;
}

/** Every call in `node`'s subtree to one of `names` (or to any SQLAlchemy API without names). */
export function findApiCalls(node: SgNode, names?: string | readonly string[]): { node: SgNode; api: ApiRef }[] {
  const wanted = names === undefined ? null : new Set(typeof names === "string" ? [names] : names);
  const last = wanted ? new Set([...wanted].map((n) => n.split(".").at(-1)!)) : null;
  const out: { node: SgNode; api: ApiRef }[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const fn = call.field("function");
    if (!fn) continue;
    // Cheap filter before resolving: the last segment must match.
    if (last) {
      const tail = fn.is("attribute") ? fn.field("attribute")?.text() : fn.is("identifier") ? fn.text() : null;
      if (!tail || !last.has(tail)) continue;
    }
    const api = apiOf(fn);
    if (api && (!wanted || wanted.has(api.name))) out.push({ node: call, api });
  }
  return out;
}

/** The local name a file can use for `name` in `module`, if it imports it already (`sa.orm.Session` or `Session`). */
export function localNameFor(node: SgNode, module: string, name: string): string | null {
  const imports = importsOf(node);
  const path = `${module}.${name}`;
  for (const [local, bound] of imports.names) if (bound === path) return local;
  for (const [local, bound] of imports.names) if (path.startsWith(`${bound}.`)) return `${local}${path.slice(bound.length)}`;
  return null;
}

export { rootOf };

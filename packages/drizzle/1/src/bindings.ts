import { type SgNode, type SgRoot } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

export type Lang = "typescript" | "tsx" | "javascript" | "jsx";

/** Drizzle's validator entry points, one per schema library. */
export const VALIDATOR_MODULES: Record<string, string> = {
  "drizzle-orm/zod": "zod",
  "drizzle-orm/valibot": "valibot",
  "drizzle-orm/typebox": "typebox",
  "drizzle-orm/arktype": "arktype",
  "drizzle-orm/effect-schema": "effect",
};

/** Whether `module` is Drizzle: `drizzle-orm` or one of its entry points (`drizzle-orm/pg-core`, `drizzle-orm/zod`). */
export function isDrizzleModule(module: string): boolean {
  return module === "drizzle-orm" || module.startsWith("drizzle-orm/");
}

/** Drizzle's entry points have no default exports. */
export const DEFAULT_EXPORTS: Record<string, string> = {};

/** A Drizzle export a node refers to. */
export interface ApiRef {
  /** The identifier or member expression that names it. */
  node: SgNode;
  /** The export's name: `pgTable`, `eq`. */
  name: string;
  /** The module it is imported from: `drizzle-orm`, `drizzle-orm/pg-core`. */
  module: string;
  /** Whether it was imported as the module's default export. */
  isDefault: boolean;
}

interface ImportEntry {
  module: string;
  /** The imported name, `default`, or `*` for a namespace. */
  imported: string;
  /** The local name node in the import statement. */
  localNode: SgNode;
}

export function langOf(node: SgNode): Lang {
  const name = node.getRoot().filename();
  if (/\.tsx$/.test(name)) return "tsx";
  if (/\.(mts|cts|ts)$/.test(name)) return "typescript";
  if (/\.jsx$/.test(name)) return "jsx";
  return "javascript";
}

export function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename?.() ?? node.getRoot().filename();
}

export function where(node: SgNode): string {
  const { start } = node.range();
  return `${fileOf(node)}:${start.line + 1}:${start.column + 1}`;
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

const tables = new WeakMap<SgRoot, Map<string, ImportEntry>>();

/** Local name → import, for every import statement in `node`'s file. */
export function importTable(node: SgNode): Map<string, ImportEntry> {
  const root = node.getRoot();
  const cached = tables.get(root);
  if (cached) return cached;
  const table = new Map<string, ImportEntry>();
  for (const statement of root.root().findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (!source) continue;
    const module = unquote(source.text());
    const clause = statement.find({ rule: { kind: "import_clause" } });
    if (!clause) continue;
    for (const child of clause.children()) {
      if (child.is("identifier")) {
        table.set(child.text(), { module, imported: "default", localNode: child });
      } else if (child.is("namespace_import")) {
        const id = child.find({ rule: { kind: "identifier" } });
        if (id) table.set(id.text(), { module, imported: "*", localNode: id });
      } else if (child.is("named_imports")) {
        for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) {
          const name = spec.field("name");
          if (!name) continue;
          const alias = spec.field("alias") ?? name;
          table.set(alias.text(), { module, imported: unquote(name.text()), localNode: alias });
        }
      }
    }
  }
  tables.set(root, table);
  return table;
}

/**
 * Where `node`'s name is declared, by the analysis: the import binding for a
 * package import, or the declaration. `undefined` when the analysis has no
 * answer (semantic analysis off), so callers fall back to the import table.
 */
export function definitionOf(node: SgNode): SgNode | null | undefined {
  let lookup;
  try {
    lookup = symbols(langOf(node)).definition;
  } catch {
    return undefined;
  }
  const edges = lookup.get(node);
  if (edges === undefined) return undefined;
  return edges[0]?.node ?? null;
}

/** The import or re-export specifier `node` sits in, read as `{ module, imported }`. */
function specifierAt(node: SgNode): { module: string; imported: string } | null {
  const chain = [node, ...node.ancestors()];
  const statement = chain.find((n) => n.is("import_statement") || n.is("export_statement"));
  const source = statement?.field("source");
  if (!statement || !source) return null;
  const module = unquote(source.text());
  const spec = chain.find((n) => n.is("import_specifier") || n.is("export_specifier"));
  if (spec) return { module, imported: unquote(spec.field("name")?.text() ?? node.text()) };
  if (chain.some((n) => n.is("namespace_import") || n.is("namespace_export"))) {
    return { module, imported: "*" };
  }
  return { module, imported: "default" };
}

function sameNode(a: SgNode, b: SgNode): boolean {
  return a.key() === b.key() || a.contains(b) || b.contains(a);
}

/** The Drizzle import `id` binds to, with shadowing checked by the analysis when it is on. */
function drizzleImportOf(id: SgNode): { module: string; imported: string } | null {
  const entry = importTable(id).get(id.text());
  const definition = definitionOf(id);
  if (entry && isDrizzleModule(entry.module)) {
    // A local declaration of the same name shadows the import here.
    if (definition && !sameNode(definition, entry.localNode)) {
      const found = specifierAt(definition);
      return found && isDrizzleModule(found.module) ? found : null;
    }
    return { module: entry.module, imported: entry.imported };
  }
  // Imported from a workspace module (a barrel) that re-exports Drizzle.
  if (entry && definition && definition.getRoot().filename() !== id.getRoot().filename()) {
    const found = specifierAt(definition);
    if (found && isDrizzleModule(found.module)) return found;
  }
  return null;
}

const IDENTIFIER_KINDS = new Set(["identifier", "jsx_identifier", "type_identifier", "shorthand_property_identifier"]);

/**
 * The Drizzle export `node` names: an identifier bound to its import (`pgTable`,
 * an alias of it), or a member of a namespace import of
 * it (`pg.pgTable`). Null for anything else, including a local function that
 * happens to share a Drizzle export's name.
 */
export function apiOf(node: SgNode | null | undefined): ApiRef | null {
  if (!node) return null;
  if (IDENTIFIER_KINDS.has(String(node.kind()))) {
    const found = drizzleImportOf(node);
    if (!found || found.imported === "*") return null;
    if (found.imported === "default") {
      const name = DEFAULT_EXPORTS[found.module];
      return name ? { node, name, module: found.module, isDefault: true } : null;
    }
    return { node, name: found.imported, module: found.module, isDefault: false };
  }
  if (node.is("member_expression") || node.is("nested_identifier")) {
    const object = node.field("object") ?? node.child(0);
    const property = node.field("property") ?? node.child(node.children().length - 1);
    if (!object || !property || !IDENTIFIER_KINDS.has(String(object.kind()))) return null;
    const found = drizzleImportOf(object);
    if (!found || found.imported !== "*") return null;
    return { node, name: property.text(), module: found.module, isDefault: false };
  }
  return null;
}

/** Whether `node` names Drizzle's `name` (one of `names`). */
export function isApi(node: SgNode | null | undefined, ...names: string[]): boolean {
  const api = apiOf(node);
  return !!api && names.includes(api.name);
}

/**
 * Local names that may stand for one of `names` in `node`'s file: the names
 * themselves and import aliases of them. A cheap filter before `apiOf`.
 */
function candidateNames(node: SgNode, names: readonly string[]): Set<string> {
  const wanted = new Set(names);
  const out = new Set(names);
  for (const [local, entry] of importTable(node)) {
    const imported = entry.imported === "default" ? DEFAULT_EXPORTS[entry.module] : entry.imported;
    if (imported && wanted.has(imported)) out.add(local);
  }
  return out;
}

/** Calls in `node`'s subtree whose callee is one of Drizzle's `names`. */
export function findApiCalls(node: SgNode, names: readonly string[]): { node: SgNode; api: ApiRef }[] {
  const wanted = new Set(names);
  const candidates = candidateNames(node, names);
  const out: { node: SgNode; api: ApiRef }[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const tail = callee?.is("member_expression") ? callee.field("property")?.text() : callee?.text();
    if (!tail || !candidates.has(tail)) continue;
    const api = apiOf(callee);
    if (api && wanted.has(api.name)) out.push({ node: call, api });
  }
  return out;
}

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter((n) => n.isNamed() && !n.is("comment"));
}

/** A function's parameter nodes (patterns), in order. */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  const params = fn.field("parameters");
  if (!params) return [];
  return params.children().filter((n) => n.isNamed() && !n.is("comment")).map((p) => {
    // required_parameter / optional_parameter (TS) wrap the pattern.
    if (p.is("required_parameter") || p.is("optional_parameter")) return p.field("pattern") ?? p;
    return p;
  });
}

/** Uses of the name declared at `nameNode`, by the analysis, without the declaration itself. */
export function usesOf(nameNode: SgNode): SgNode[] {
  // `get` is undefined when nothing references the name.
  const refs = symbols(langOf(nameNode)).references.get(nameNode) ?? [];
  return refs.map((edge) => edge.node).filter((n) => n.key() !== nameNode.key());
}

/** The `const x = ...` declarator the name at `node` refers to, in any workspace file, or null. */
export function declaratorOf(node: SgNode): SgNode | null {
  const definition = definitionOf(node) ?? node;
  for (const candidate of [definition, ...definition.ancestors()]) {
    if (candidate.is("variable_declarator")) {
      const name = candidate.field("name");
      return name && (name.key() === definition.key() || name.contains(definition)) ? candidate : null;
    }
    if (candidate.is("statement_block") || candidate.is("program")) return null;
  }
  return null;
}

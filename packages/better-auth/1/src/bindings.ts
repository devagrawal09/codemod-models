import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { languageOf, perFile, unquote } from "./syntax.ts";

/** Whether a module is one of Better Auth's: `better-auth`, `better-auth/...` or `@better-auth/...`. */
export function isBetterAuthModule(source: string): boolean {
  return source === "better-auth" || source.startsWith("better-auth/") || source.startsWith("@better-auth/");
}

/** A Better Auth export: its name and the module it comes from (`*` for a namespace import). */
export interface Api {
  name: string;
  module: string;
}

type Imports = Map<string, Api>;
const CACHE = "__betterAuthImports";

/** Names a file imports from Better Auth modules: local name → export. */
function directImports(node: SgNode): Imports {
  return perFile(CACHE, node, (root) => {
    const out: Imports = new Map();
    for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
      const source = imp.field("source");
      const module = source ? unquote(source.text()) : "";
      if (!isBetterAuthModule(module)) continue;
      for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
        const name = spec.field("name")?.text();
        if (name) out.set(spec.field("alias")?.text() ?? name, { name, module });
      }
      const ns = imp.find({ rule: { kind: "namespace_import" } });
      const nsName = ns?.children().find((c) => c.kind() === "identifier")?.text();
      if (nsName) out.set(nsName, { name: "*", module });
    }
    return out;
  });
}

const NAMES = "__betterAuthImportedNames";

/** Every local name a file's imports bind, from any module. */
export function importedNames(node: SgNode): Set<string> {
  return perFile(NAMES, node, (root) => {
    const out = new Set<string>();
    for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
      for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
        const local = spec.field("alias") ?? spec.field("name");
        if (local) out.add(local.text());
      }
      const clause = imp.find({ rule: { kind: "import_clause" } });
      for (const c of clause?.children() ?? []) if (c.kind() === "identifier") out.add(c.text());
      const ns = imp.find({ rule: { kind: "namespace_import" } });
      const nsName = ns?.children().find((c) => c.kind() === "identifier")?.text();
      if (nsName) out.add(nsName);
    }
    return out;
  });
}

function importSource(def: SgNode): string | null {
  for (const node of [def, ...def.ancestors()]) {
    if (node.kind() === "import_statement" || node.kind() === "export_statement") {
      const source = node.field("source");
      return source ? unquote(source.text()) : null;
    }
  }
  return null;
}

/**
 * The Better Auth export a name or `ns.name` means, through its import
 * binding: an alias, a namespace import, or a re-export in a workspace
 * barrel. Null for anything else, so a local `betterAuth` is not Better Auth's.
 */
export function apiOf(node: SgNode | null | undefined): Api | null {
  if (!node) return null;
  const root = node.getRoot().root();
  const imports = directImports(root);
  if (node.kind() === "member_expression") {
    const object = node.field("object");
    const property = node.field("property");
    if (object?.kind() !== "identifier" || !property) return null;
    const ns = imports.get(object.text());
    return ns?.name === "*" ? { name: property.text(), module: ns.module } : null;
  }
  if (node.kind() !== "identifier") return null;
  const direct = imports.get(node.text());
  if (direct) return direct.name === "*" ? null : direct;
  // Only an imported name can reach a Better Auth module through a barrel; a local one can't.
  if (!importedNames(root).has(node.text())) return null;
  // An imported name means one export throughout its file (shadowing aside), so it resolves once.
  const resolved = barrelCache(root);
  if (resolved.has(node.text())) return resolved.get(node.text()) ?? null;
  const api = throughBarrel(node);
  resolved.set(node.text(), api);
  return api;
}

const BARRELS = "__betterAuthBarrels";

function barrelCache(node: SgNode): Map<string, Api | null> {
  return perFile(BARRELS, node, () => new Map<string, Api | null>());
}

function throughBarrel(node: SgNode): Api | null {
  let def: { node: SgNode; exportName: string | null; kind: string } | undefined;
  try {
    def = symbols(languageOf(node.getRoot().filename())).definition.get(node)?.[0];
  } catch {
    return null;
  }
  if (!def || def.kind === "local") return null;
  const source = importSource(def.node);
  if (!source || !isBetterAuthModule(source)) return null;
  return { name: def.exportName ?? def.node.text(), module: source };
}

/** Whether `node` names export `name` of one of `modules` (any Better Auth module when omitted). */
export function isApi(node: SgNode | null | undefined, name: string, modules?: readonly string[]): boolean {
  const api = apiOf(node);
  return !!api && api.name === name && (!modules || modules.includes(api.module));
}

/** Whether a file imports anything from a Better Auth module (a cheap filter before parsing deeper). */
export function importsBetterAuth(root: SgNode): boolean {
  return directImports(root).size > 0;
}

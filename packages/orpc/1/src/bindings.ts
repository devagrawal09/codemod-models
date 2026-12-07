import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { languageOf, unquote } from "./syntax.ts";

/** The export of an oRPC module a name or `ns.name` means. */
export interface Api {
  /** The export name, like `os` or `RPCLink`. */
  name: string;
  /** The module it comes from, like `@orpc/server/fetch`. */
  module: string;
}

export const isOrpcModule = (specifier: string): boolean => specifier.startsWith("@orpc/");

type Imports = Map<string, Api>;
const CACHE = "__orpcImports";

/** Exports a file imports directly from oRPC modules: local name → export (`*` for a namespace). */
function directImports(root: SgNode): Imports {
  const holder = root as unknown as Record<string, Imports | undefined>;
  const cached = holder[CACHE];
  if (cached) return cached;
  const out: Imports = new Map();
  for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = imp.field("source");
    const module = source ? unquote(source.text()) : "";
    if (!isOrpcModule(module)) continue;
    for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name")?.text();
      if (name) out.set(spec.field("alias")?.text() ?? name, { name, module });
    }
    const ns = imp.find({ rule: { kind: "namespace_import" } });
    const nsName = ns?.children().find((c) => c.kind() === "identifier")?.text();
    if (nsName) out.set(nsName, { name: "*", module });
  }
  holder[CACHE] = out;
  return out;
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
 * The oRPC export a name or `ns.name` means, through its import binding: an
 * alias, a namespace import, or a re-export in a workspace barrel. Null for
 * anything else, so a local `os` or `call` is never oRPC's.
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
  if (node.kind() !== "identifier" && node.kind() !== "type_identifier") return null;
  const direct = imports.get(node.text());
  if (direct) return direct.name === "*" ? null : direct;
  if (node.kind() !== "identifier") return null;
  let def: { node: SgNode; exportName: string | null; kind: string } | undefined;
  try {
    def = symbols(languageOf(root.getRoot().filename())).definition.get(node)?.[0];
  } catch {
    return null;
  }
  if (!def || def.kind === "local") return null;
  const source = importSource(def.node);
  if (!source || !isOrpcModule(source)) return null;
  return { name: def.exportName ?? def.node.text(), module: source };
}

/** `apiOf` narrowed to exports named `names` (any oRPC module). */
export function apiNamed(node: SgNode | null | undefined, ...names: string[]): string | null {
  const api = apiOf(node);
  return api && names.includes(api.name) ? api.name : null;
}

/** Whether a file imports anything from an oRPC module. */
export function importsOrpc(root: SgNode): boolean {
  return directImports(root).size > 0 || root.findAll({ rule: { kind: "import_statement" } }).some((imp) => {
    const source = imp.field("source");
    return !!source && isOrpcModule(unquote(source.text()));
  });
}

/** Every name in `node`'s subtree that means an oRPC export, with that export. */
export function findApiUses(node: SgNode): { node: SgNode; api: string; module: string }[] {
  const root = node.getRoot().root();
  const imports = directImports(root);
  if (!imports.size) return [];
  const out: { node: SgNode; api: string; module: string }[] = [];
  for (const id of node.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }] } })) {
    const parent = id.parent();
    if (parent?.kind() === "import_specifier" || parent?.kind() === "namespace_import") continue;
    if (parent?.kind() === "member_expression" && parent.field("property")?.equals(id)) continue;
    const imp = imports.get(id.text());
    if (!imp) continue;
    if (imp.name === "*") {
      if (parent?.kind() === "member_expression" && parent.field("object")?.equals(id)) {
        const property = parent.field("property");
        if (property) out.push({ node: parent, api: property.text(), module: imp.module });
      }
      continue;
    }
    out.push({ node: id, api: imp.name, module: imp.module });
  }
  return out;
}

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { languageOf, unquote } from "./syntax.ts";

type Imports = Map<string, string>;

/** Exports a file imports directly from `modules`: local name → export name (`*` for a namespace). */
function directImports(root: SgNode, modules: ReadonlySet<string>, cacheKey: string): Imports {
  const holder = root as unknown as Record<string, Imports | undefined>;
  const cached = holder[cacheKey];
  if (cached) return cached;
  const out: Imports = new Map();
  for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = imp.field("source");
    if (!source || !modules.has(unquote(source.text()))) continue;
    for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name")?.text();
      if (name) out.set(spec.field("alias")?.text() ?? name, name);
    }
    const ns = imp.find({ rule: { kind: "namespace_import" } });
    const nsName = ns?.children().find((c) => c.kind() === "identifier")?.text();
    if (nsName) out.set(nsName, "*");
  }
  holder[cacheKey] = out;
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
 * Makes `apiOf(node)`: the export of one of `modules` that a name or
 * `ns.name` means, through its import binding: an alias, a namespace import,
 * or a re-export in a workspace barrel. Null for anything else.
 */
export function importBindings(modules: Iterable<string>) {
  const set = new Set(modules);
  const cacheKey = `__imports:${[...set].sort().join(",")}`;
  return function apiOf(node: SgNode | null | undefined): string | null {
    if (!node) return null;
    const root = node.getRoot().root();
    const imports = directImports(root, set, cacheKey);
    if (node.kind() === "member_expression") {
      const object = node.field("object");
      const property = node.field("property");
      if (object?.kind() === "identifier" && property && imports.get(object.text()) === "*") return property.text();
      return null;
    }
    if (node.kind() !== "identifier") return null;
    const direct = imports.get(node.text());
    if (direct) return direct === "*" ? null : direct;
    let def: { node: SgNode; exportName: string | null; kind: string } | undefined;
    try {
      def = symbols(languageOf(root.getRoot().filename())).definition.get(node)?.[0];
    } catch {
      return null;
    }
    if (!def || def.kind === "local") return null;
    const source = importSource(def.node);
    if (!source || !set.has(source)) return null;
    return def.exportName ?? def.node.text();
  };
}

/** Whether a file imports anything from `modules`. */
export function importsFrom(root: SgNode, modules: ReadonlySet<string>): boolean {
  return root.findAll({ rule: { kind: "import_statement" } }).some((imp) => {
    const source = imp.field("source");
    return !!source && modules.has(unquote(source.text()));
  });
}

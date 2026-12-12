import { is, named, programOf, stringValue, walk, type Node } from "./ast.ts";
import { hasExtension, specifierKind, type SpecifierKind } from "./specifiers.ts";

export type ImportForm =
  /** `import x from "m"`, `import { a } from "m"`, `import * as ns from "m"`. */
  | "static"
  /** `import "m"`. */
  | "side-effect"
  /** `import("m")`. */
  | "dynamic"
  /** `export { a } from "m"`, `export * from "m"`. */
  | "reexport";

export interface ImportFact {
  node: Node;
  form: ImportForm;
  /** The specifier's string node (null for a dynamic import of an expression). */
  source: Node | null;
  specifier: string | null;
  specifierKind: SpecifierKind | null;
  /** Whether a relative specifier ends in an extension; null for other kinds. */
  extension: boolean | null;
  default: string | null;
  namespace: string | null;
  named: { imported: string; local: string }[];
  /** `import type`, `export type ... from`. */
  typeOnly: boolean;
  /** The `with { type: "json" }` clause's text, if any. */
  attributes: string | null;
}

function fact(node: Node, form: ImportForm, source: Node | null): ImportFact {
  const specifier = stringValue(source);
  const kind = specifier === null ? null : specifierKind(specifier);
  return {
    node, form, source, specifier, specifierKind: kind,
    extension: kind === "relative" ? hasExtension(specifier!) : null,
    default: null, namespace: null, named: [], typeOnly: false, attributes: null,
  };
}

/** Every import, re-export and `import()` in the file. */
export function findImports(root: Node): ImportFact[] {
  const out: ImportFact[] = [];
  for (const node of walk(programOf(root))) {
    const kind = node.kind();
    if (kind === "import_statement") {
      const f = fact(node, "static", node.field("source"));
      f.typeOnly = /^import\s+type\b/.test(node.text());
      const clause = node.children().find((c) => c.kind() === "import_clause");
      if (!clause) f.form = "side-effect";
      for (const part of clause ? named(clause) : []) {
        if (part.kind() === "identifier") f.default = part.text();
        else if (part.kind() === "namespace_import") f.namespace = named(part)[0]?.text() ?? null;
        else if (part.kind() === "named_imports") {
          for (const spec of named(part).filter((s) => s.kind() === "import_specifier")) {
            const name = spec.field("name")?.text() ?? "";
            f.named.push({ imported: name, local: spec.field("alias")?.text() ?? name });
          }
        }
      }
      const attributes = node.children().find((c) => c.kind() === "import_attribute");
      f.attributes = attributes?.text() ?? null;
      out.push(f);
    } else if (kind === "export_statement" && node.field("source")) {
      const f = fact(node, "reexport", node.field("source"));
      f.typeOnly = /^export\s+type\b/.test(node.text());
      out.push(f);
    } else if (kind === "call_expression" && node.field("function")?.kind() === "import") {
      const arg = named(node.field("arguments") ?? node)[0] ?? null;
      out.push(fact(node, "dynamic", arg && ["string", "template_string"].includes(arg.kind()) ? arg : null));
    }
  }
  return out;
}

export interface EsmExport {
  node: Node;
  /** The exported names (`default` for a default export); empty for `export * from`. */
  names: string[];
  /** The re-exported module, if any. */
  from: string | null;
}

/** Every `export` statement. */
export function findEsmExports(root: Node): EsmExport[] {
  const out: EsmExport[] = [];
  for (const node of named(programOf(root))) {
    if (node.kind() !== "export_statement") continue;
    const names: string[] = [];
    if (/^export\s+default\b/.test(node.text())) names.push("default");
    const declaration = node.field("declaration");
    if (declaration) {
      const own = declaration.field("name");
      if (own) names.push(own.text());
      for (const d of named(declaration).filter((d) => d.kind() === "variable_declarator")) {
        const n = d.field("name");
        if (n && is(n, "identifier")) names.push(n.text());
      }
    }
    const clause = node.children().find((c) => c.kind() === "export_clause");
    for (const spec of clause ? named(clause).filter((s) => s.kind() === "export_specifier") : []) {
      names.push(spec.field("alias")?.text() ?? spec.field("name")?.text() ?? "");
    }
    out.push({ node, names, from: stringValue(node.field("source")) });
  }
  return out;
}

/** Whether the file uses ESM syntax: `import`/`export` statements or `import.meta`. */
export function hasEsmSyntax(root: Node): boolean {
  const program = programOf(root);
  if (named(program).some((s) => s.kind() === "import_statement" || s.kind() === "export_statement")) return true;
  return walk(program).some((n) => n.kind() === "meta_property" && /^import/.test(n.text()));
}

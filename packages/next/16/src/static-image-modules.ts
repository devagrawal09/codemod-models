import type { SgNode } from "codemod/ast-grep";
import { type UnknownFact, unknownFact } from "./facts.ts";
import { fileOf, propertyName, stringValue } from "./syntax.ts";

// Next 16's next-image-loader file types, including SVG (declared `any` by Next).
const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|avif|ico|bmp|svg)$/i;
const VISIBLE_IMAGE = /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|svg)(?=[\s'"`}]|$)/i;
const members = (node: SgNode | null) => node?.children().filter(child => child.isNamed() && child.kind() !== "comment") ?? [];
const has = (node: SgNode, kind: string) => node.children().some(child => child.kind() === kind);

export type StaticImageModuleForm = "import-default" | "import-namespace" | "import-side-effect"
  | "export-default" | "export-namespace" | "export-star" | "dynamic-import";

/** A source request for an image module; not proof of resolution or of the app's loader configuration. */
export interface StaticImageModuleReference {
  file: string;
  /** The cooked specifier, including its full relative or alias path. No resource query or fragment. */
  specifier: string;
  /** The sole specifier literal; its range identifies this occurrence. */
  literal: SgNode;
  form: StaticImageModuleForm;
  extension: string;
}

/** An image-looking module request whose source form does not establish a supported runtime import. */
export interface StaticImageModuleUnknown extends UnknownFact {
  node: SgNode;
  specifier?: string;
}

function moduleForm(statement: SgNode): StaticImageModuleForm | "type-only" | null {
  const importing = statement.kind() === "import_statement";
  const clause = statement.children().find(child => child.kind() === (importing ? "import_clause" : "export_clause")) ?? null;
  const group = importing ? members(clause).find(child => child.kind() === "named_imports") ?? null : clause;
  const names = members(group);
  const values = names.filter(node => !has(node, "type"));
  if (values.some(value => propertyName(value.field("name")) !== "default")) return null;
  if (importing && clause) {
    if (has(clause, "namespace_import")) return "import-namespace";
    if (has(clause, "identifier")) return "import-default";
  }
  if (values.length) return importing ? "import-default" : "export-default";
  if (names.length) return "type-only";
  if (importing) return "import-side-effect";
  if (has(statement, "namespace_export")) return "export-namespace";
  return has(statement, "*") ? "export-star" : null;
}

// Tree-sitter's TypeScript grammar also represents `typeof import(...)` and
// type-position `import(...).default` as calls, even though they never load code.
const TYPE_CONTEXTS = new Set([
  "type_alias_declaration", "type_annotation", "type_arguments", "type_parameters", "type_query",
  "interface_declaration", "implements_clause", "ambient_declaration",
]);
function typePosition(node: SgNode): boolean {
  let child = node;
  for (const parent of node.ancestors()) {
    const kind = parent.kind();
    if (TYPE_CONTEXTS.has(kind) ||
      (kind === "as_expression" || kind === "satisfies_expression") && !members(parent)[0]?.equals(child)) return true;
    child = parent;
  }
  return false;
}

/** Some TS type arguments containing `import(...)` parse as comparisons. */
function uncertainCall(call: SgNode, typescript: boolean): boolean {
  if (call.find({ rule: { kind: "ERROR" } })) return true;
  let child = call;
  for (const parent of call.ancestors()) {
    const kind = parent.kind();
    if (kind === "ERROR") return true;
    if (typescript && kind === "binary_expression" && parent.field("operator")?.text() === "<" &&
      parent.field("right")?.equals(child)) return true;
    if (kind === "program" || kind === "statement_block") break;
    child = parent;
  }
  return false;
}

/**
 * Literal script-module requests for Next's built-in static image formats. The
 * fact belongs to the module specifier, regardless of consumers, aliases or
 * re-exports elsewhere. No filesystem lookup, type inference, or loader
 * assumption: callers must verify both resolution and the applicable pipeline.
 * Resource queries/fragments, URL expressions, and explicit type-only requests
 * are outside the model. Opaque requests are reported only when image syntax
 * is visible on a recognizable import/require expression.
 */
export function findStaticImageModules(node: SgNode): {
  imports: StaticImageModuleReference[];
  unknowns: StaticImageModuleUnknown[];
} {
  const root = node.getRoot().root();
  const file = fileOf(node);
  const imports: StaticImageModuleReference[] = [];
  const unknowns: StaticImageModuleUnknown[] = [];
  if (/\.d\.[cm]?ts$/.test(file)) return { imports, unknowns };
  const typescript = /\.(?:[cm]?ts|tsx)$/.test(file);
  const opaque = (at: SgNode, why: string, specifier?: string) => {
    unknowns.push({ ...unknownFact(file, at.range().start.line + 1, why), node: at,
      ...(specifier !== undefined ? { specifier } : {}) });
  };
  const add = (literal: SgNode | null, form: StaticImageModuleForm | null, why: string) => {
    if (!literal) return;
    const specifier = stringValue(literal);
    if (specifier === null) {
      if (VISIBLE_IMAGE.test(literal.text())) opaque(literal, why);
      return;
    }
    // A leading # can be a package import alias; a later one is a fragment.
    if (specifier.includes("?") || specifier.indexOf("#", 1) !== -1) return;
    const extension = IMAGE_EXTENSION.exec(specifier)?.[1]?.toLowerCase();
    if (!extension) return;
    if (form && /^[^!\x00-\x1f\x7f\\]+$/.test(specifier) && !/^(?:[a-z][\w+.-]*:|\/\/)/i.test(specifier))
      imports.push({ file, specifier, literal, form, extension });
    else opaque(literal, form ? "static image specifier may use an external or custom loader" : why, specifier);
  };
  for (const candidate of root.findAll({ rule: { any: [
    { kind: "import_statement" }, { kind: "export_statement" }, { kind: "call_expression" },
  ] } })) {
    if (candidate.kind() !== "call_expression") {
      if (has(candidate, "type") || typePosition(candidate)) continue;
      const cjs = candidate.children().find(child => child.kind() === "import_require_clause");
      const source = candidate.field("source") ?? cjs?.field("source") ?? null;
      if (!source) continue;
      const attributed = has(candidate, "import_attribute");
      const malformed = !!candidate.find({ rule: { kind: "ERROR" } });
      const form = cjs || attributed || malformed ? null : moduleForm(candidate);
      if (form !== "type-only") add(source, form, cjs ? "CommonJS image import needs review"
        : attributed || malformed ? "image import with attributes or unparsed syntax needs review"
        : "named image import is not the built-in loader's default export");
      continue;
    }
    const callee = candidate.field("function");
    const dynamic = callee?.kind() === "import";
    if (!dynamic && !(callee?.kind() === "identifier" && callee.text() === "require")) continue;
    if (typePosition(candidate)) continue;
    const args = candidate.field("arguments");
    const [source, ...rest] = members(args);
    if (!source) continue;
    const custom = args?.children().some(child =>
      child.kind() === "comment" && /\b(?:webpack|turbopack)\w+\b/.test(child.text()));
    add(source, dynamic && !rest.length && !custom && !uncertainCall(candidate, typescript) ? "dynamic-import" : null,
      dynamic ? "dynamic image import is not a single unconfigured literal" : "require of an image may need a CommonJS loader");
  }
  return { imports, unknowns };
}

import { getNextConfig, type AppRouterApp } from "./app-router.ts";
import { configMembers, configProofProblem, configRequire, readConfig } from "./config.ts";
import { parseFile } from "./syntax.ts";

/** Next's image-loader rule is not evidence about custom webpack or Turbopack
 * rules. `unoptimized` controls delivery, not the imported module shape. */
export function stockImageLoader(app: AppRouterApp): boolean {
  const config = getNextConfig(app);
  if (!config) return true;
  if (config.kind !== "object" || config.wrappers.length || config.unknownOptions.length) return false;
  const root = parseFile(config.file).root();
  const parsed = readConfig(root, config.file);
  if (!parsed || configProofProblem(root, undefined, configRequire(root))) return false;
  for (const member of configMembers(parsed.node)) {
    const key = propertyName(member.field("key") ?? member.field("name") ?? member);
    if (!key || ["webpack", "turbopack", "experimental"].includes(key)) return false;
    if (key !== "images") continue;
    const images = member.field("value");
    if (!images?.is("object")) return false;
    for (const option of configMembers(images)) {
      const name = propertyName(option.field("key"));
      if (!name || (name === "disableStaticImages" && !option.field("value")?.is("false"))) return false;
    }
  }
  return true;
}

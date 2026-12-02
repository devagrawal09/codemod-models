import { symbols, type AnalysisLanguage, type SgNode } from "codemod/ast-grep";
import { ADAPTERS } from "./project.ts";

const MODULES = new Set<string>(Object.values(ADAPTERS));

export function languageOf(path: string): AnalysisLanguage {
  if (path.endsWith(".tsx")) return "tsx";
  if (path.endsWith(".jsx")) return "jsx";
  if (/\.[mc]?js$/.test(path)) return "javascript";
  return "typescript";
}

function unquote(text: string): string {
  return text.slice(1, -1);
}

/** The router exports a file imports directly: local name → export name (`*` for a namespace). */
function directImports(root: SgNode): Map<string, string> {
  const cache = (root as unknown as { __tsrImports?: Map<string, string> }).__tsrImports;
  if (cache) return cache;
  const out = new Map<string, string>();
  for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = imp.field("source");
    if (!source || !MODULES.has(unquote(source.text()))) continue;
    for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name")?.text();
      if (name) out.set(spec.field("alias")?.text() ?? name, name);
    }
    const ns = imp.find({ rule: { kind: "namespace_import" } });
    const nsName = ns?.children().find((c) => c.kind() === "identifier")?.text();
    if (nsName) out.set(nsName, "*");
  }
  (root as unknown as { __tsrImports?: Map<string, string> }).__tsrImports = out;
  return out;
}

/** The module a definition the symbol table gave comes from, when it is an import or re-export statement. */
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
 * The router export a name or `ns.name` means, through its import binding:
 * an alias, a namespace import, or a re-export in a workspace barrel. Null
 * for anything else, such as a local function that happens to be named `Link`.
 */
export function routerApiOf(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  const root = node.getRoot().root();
  const imports = directImports(root);
  if (node.kind() === "member_expression" || node.kind() === "nested_identifier") {
    const object = node.field("object") ?? node.children()[0];
    const property = node.field("property") ?? node.children().at(-1);
    if (object && property && object.kind() === "identifier" && imports.get(object.text()) === "*") return property.text();
    return null;
  }
  if (node.kind() !== "identifier" && node.kind() !== "type_identifier") return null;
  const direct = imports.get(node.text());
  if (direct && direct !== "*") return direct;
  if (direct === "*") return null;
  // Not imported from the router directly: follow it through barrels.
  let def: { node: SgNode; exportName: string | null; kind: string } | undefined;
  try {
    def = symbols(languageOf(root.getRoot().filename())).definition.get(node)?.[0];
  } catch {
    return null;
  }
  if (!def || def.kind === "local") return null;
  const source = importSource(def.node);
  if (!source || !MODULES.has(source)) return null;
  return def.exportName ?? def.node.text();
}

/** The callee of a call, past curried calls: `createFileRoute('/x')` in `createFileRoute('/x')({...})`. */
export function innermostCallee(call: SgNode): { callee: SgNode | null; inner: SgNode } {
  let inner = call;
  let callee = call.field("function");
  while (callee && callee.kind() === "call_expression") {
    inner = callee;
    callee = callee.field("function");
  }
  // `createRootRouteWithContext<Ctx>()` puts type arguments between.
  return { callee, inner };
}

export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return unquote(node.text());
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) return unquote(node.text());
  if (node.kind() === "jsx_expression") return stringValue(node.children().find((c) => c.isNamed()));
  if (node.kind() === "parenthesized_expression") return stringValue(node.children().find((c) => c.isNamed()));
  if (node.kind() === "as_expression" || node.kind() === "satisfies_expression") return stringValue(node.children()[0]);
  return null;
}

/** The string literal node behind a value (`'/x'`, `{'/x'}`, `'/x' as const`), or null. */
export function stringNode(node: SgNode | null | undefined): SgNode | null {
  if (!node) return null;
  if (node.kind() === "string") return node;
  if (node.kind() === "template_string") return stringValue(node) === null ? null : node;
  if (["jsx_expression", "parenthesized_expression"].includes(String(node.kind()))) return stringNode(node.children().find((c) => c.isNamed()));
  if (node.kind() === "as_expression" || node.kind() === "satisfies_expression") return stringNode(node.children()[0]);
  return null;
}

/** A property of an object literal by key, as the pair node; null when absent or not an object. */
export function propertyOf(object: SgNode | null | undefined, key: string): SgNode | null {
  if (!object || object.kind() !== "object") return null;
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const k = child.field("key");
      const text = k?.kind() === "string" ? unquote(k.text()) : k?.text();
      if (text === key) return child;
    }
    if ((child.kind() === "shorthand_property_identifier" || child.kind() === "method_definition") && (child.field("name")?.text() ?? child.text()) === key) return child;
  }
  return null;
}

/** The value a property gives: a pair's value, a shorthand's identifier, a method itself. */
export function propertyValue(property: SgNode | null): SgNode | null {
  if (!property) return null;
  if (property.kind() === "pair") return property.field("value");
  return property;
}

export function firstArgument(call: SgNode): SgNode | null {
  return call.field("arguments")?.children().find((c) => c.isNamed() && c.kind() !== "comment") ?? null;
}

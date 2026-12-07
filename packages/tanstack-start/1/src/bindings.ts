import { type SgNode } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";

const PACKAGES = ["@tanstack/react-start", "@tanstack/solid-start", "@tanstack/vue-start", "@tanstack/start"];
/** Start's modules apps import APIs from (the root and its `server` and `api` entries). */
export const START_MODULES = new Set(PACKAGES.flatMap((p) => [p, `${p}/server`, `${p}/api`]));

export function languageOf(path: string): AnalysisLanguage {
  if (path.endsWith(".tsx")) return "tsx";
  if (path.endsWith(".jsx")) return "jsx";
  if (/\.[mc]?js$/.test(path)) return "javascript";
  return "typescript";
}

function unquote(text: string): string {
  return text.slice(1, -1);
}

/** Start exports a file imports directly: local name → export name (`*` for a namespace). */
function directImports(root: SgNode): Map<string, string> {
  const holder = root as unknown as { __startImports?: Map<string, string> };
  if (holder.__startImports) return holder.__startImports;
  const out = new Map<string, string>();
  for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = imp.field("source");
    if (!source || !START_MODULES.has(unquote(source.text()))) continue;
    for (const spec of imp.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name")?.text();
      if (name) out.set(spec.field("alias")?.text() ?? name, name);
    }
    const ns = imp.find({ rule: { kind: "namespace_import" } });
    const nsName = ns?.children().find((c) => c.kind() === "identifier")?.text();
    if (nsName) out.set(nsName, "*");
  }
  holder.__startImports = out;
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
 * The Start export a name or `ns.name` means, through its import binding:
 * an alias, a namespace import, or a re-export in a workspace barrel.
 */
export function startApiOf(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  const root = node.getRoot().root();
  const imports = directImports(root);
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
  if (!source || !START_MODULES.has(source)) return null;
  return def.exportName ?? def.node.text();
}

/** The declaration a local name points at (its `variable_declarator`), following imports across files. */
export function declaratorOf(node: SgNode): SgNode | null {
  if (node.kind() !== "identifier") return null;
  let def: SgNode | undefined;
  try {
    def = symbols(languageOf(node.getRoot().filename())).definition.get(node)?.[0]?.node;
  } catch {
    return null;
  }
  return (def && [def, ...def.ancestors()].find((n) => n.kind() === "variable_declarator")) ?? null;
}

export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return unquote(node.text());
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) return unquote(node.text());
  return null;
}

/** A property of an object literal by key, as the pair (or shorthand or method) node. */
export function propertyOf(object: SgNode | null | undefined, key: string): SgNode | null {
  if (!object || object.kind() !== "object") return null;
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const k = child.field("key");
      if ((k?.kind() === "string" ? unquote(k.text()) : k?.text()) === key) return child;
    }
    if ((child.kind() === "shorthand_property_identifier" || child.kind() === "method_definition") && (child.field("name")?.text() ?? child.text()) === key) return child;
  }
  return null;
}

export function propertyValue(property: SgNode | null): SgNode | null {
  if (!property) return null;
  if (property.kind() === "pair") return property.field("value");
  return property;
}

/** The properties of an object literal, by key. */
export function propertiesOf(object: SgNode | null | undefined): { key: string; node: SgNode; value: SgNode }[] {
  if (!object || object.kind() !== "object") return [];
  const out: { key: string; node: SgNode; value: SgNode }[] = [];
  for (const child of object.children()) {
    if (child.kind() === "pair") {
      const k = child.field("key");
      const value = child.field("value");
      if (k && value) out.push({ key: k.kind() === "string" ? unquote(k.text()) : k.text(), node: child, value });
    } else if (child.kind() === "shorthand_property_identifier") {
      out.push({ key: child.text(), node: child, value: child });
    } else if (child.kind() === "method_definition") {
      const name = child.field("name")?.text();
      if (name) out.push({ key: name, node: child, value: child });
    }
  }
  return out;
}

export function firstArgument(call: SgNode): SgNode | null {
  return call.field("arguments")?.children().find((c) => c.isNamed() && c.kind() !== "comment") ?? null;
}

/**
 * The links of a builder chain, innermost first:
 * `createServerFn({ method: 'POST' }).validator(v).handler(fn)` gives
 * `createServerFn(...)`, then `.validator(v)`, then `.handler(fn)`.
 */
export interface ChainLink {
  /** The method name; for the first link, the callee as written. */
  name: string;
  call: SgNode;
  callee: SgNode;
}

export function chainOf(outer: SgNode): ChainLink[] {
  const links: ChainLink[] = [];
  let node: SgNode | null = outer;
  while (node && node.kind() === "call_expression") {
    const callee: SgNode | null = node.field("function");
    if (!callee) break;
    if (callee.kind() === "member_expression") {
      links.unshift({ name: callee.field("property")?.text() ?? "", call: node, callee });
      node = callee.field("object");
    } else {
      links.unshift({ name: callee.text(), call: node, callee });
      break;
    }
  }
  return links;
}

/** The outermost call of the chain `call` starts: walks up through `.x(...)` links. */
export function outermostOfChain(call: SgNode): SgNode {
  let node = call;
  for (;;) {
    const member = node.parent();
    if (member?.kind() !== "member_expression" || !member.field("object")?.equals(node)) return node;
    const next = member.parent();
    if (next?.kind() !== "call_expression" || !next.field("function")?.equals(member)) return node;
    node = next;
  }
}

import type { SgNode } from "codemod/ast-grep";

/** What a page, layout, boundary or route handler module exports. */
export interface RouteModule {
  file: string;
  client: boolean;
  /** The default export: a function (its props), a re-export, or missing. */
  component: {
    kind: "function" | "reexport" | "none";
    /** Prop names destructured from the first parameter; null when props are taken whole. */
    props: string[] | null;
    /** Whether the function takes a parameter at all. */
    takesProps: boolean;
    reexportFrom: string | null;
    /** An async function: a server component, which can't render on the client. */
    async: boolean;
    /** A function that never returns a value, such as a page that only calls notFound(). */
    returnsNothing: boolean;
  };
  metadata: "none" | "value" | "function";
  viewport: "none" | "value" | "function";
  /** `redirect`/`notFound`/`forbidden`/`unauthorized` imported from next/navigation. */
  guards: boolean;
  /** HTTP methods a route handler exports, with how many parameters each takes (null: unknown). */
  handlers: { method: string; arity: number | null }[];
  /** Non-HTTP handler understood by next-ws, not by Next's HTTP dispatcher. */
  upgrade: boolean;
  /** `export default` of robots.ts / sitemap.ts style metadata routes. */
  hasDefault: boolean;
}

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const FUNCTION_KINDS = ["function_declaration", "function_expression", "arrow_function", "generator_function_declaration"];

/** A function whose block body has no `return <value>` of its own (nested functions don't count). */
function returnsNothing(fn: SgNode): boolean {
  const body = fn.field("body");
  if (body?.kind() !== "statement_block") return false;
  const own = (node: SgNode) => node.ancestors().find((a) => [...FUNCTION_KINDS, "method_definition"].includes(String(a.kind())))?.id() === fn.id();
  return !body.findAll({ rule: { kind: "return_statement" } }).some((r) => own(r) && r.children().some((c) => c.isNamed() && c.kind() !== "comment"));
}

export function readRouteModule(root: SgNode, file: string): RouteModule {
  const facts: RouteModule = {
    file,
    client: hasDirective(root, "use client"),
    component: { kind: "none", props: null, takesProps: false, reexportFrom: null, async: false, returnsNothing: false },
    metadata: "none",
    viewport: "none",
    guards: false,
    handlers: [],
    upgrade: false,
    hasDefault: false,
  };
  for (const statement of root.children()) {
    if (statement.kind() === "import_statement") {
      const from = unquote(statement.field("source")?.text() ?? "");
      if (from === "next/navigation") {
        const names = statement.findAll({ rule: { kind: "import_specifier" } }).map((s) => s.field("name")?.text());
        if (names.some((n) => n === "redirect" || n === "notFound" || n === "permanentRedirect" || n === "forbidden" || n === "unauthorized")) facts.guards = true;
      }
      continue;
    }
    if (statement.kind() !== "export_statement") continue;
    const isDefault = statement.children().some((c) => c.kind() === "default");
    const source = statement.field("source");
    if (source) {
      for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) {
        const exported = (spec.field("alias") ?? spec.field("name"))?.text();
        if (exported === "default") {
          facts.hasDefault = true;
          facts.component = { kind: "reexport", props: null, takesProps: true, reexportFrom: unquote(source.text()), async: false, returnsNothing: false };
        }
        if (exported && METHODS.includes(exported)) facts.handlers.push({ method: exported, arity: null });
        if (exported === "UPGRADE") facts.upgrade = true;
      }
      continue;
    }
    if (isDefault) {
      facts.hasDefault = true;
      const target = statement.field("declaration") ?? statement.field("value");
      const fn = target && functionOf(root, target);
      if (fn) facts.component = { kind: "function", ...propsOf(fn), reexportFrom: null, async: /^async\b/.test(fn.text()), returnsNothing: returnsNothing(fn) };
      continue;
    }
    for (const [name, value, local] of declaredNames(statement)) {
      if (METHODS.includes(name)) facts.handlers.push({ method: name, arity: arityOf(root, value ?? (local ? identifierLike(root, local) : null)) });
      if (name === "UPGRADE") facts.upgrade = true;
      if (name === "metadata") facts.metadata = "value";
      if (name === "generateMetadata") facts.metadata = "function";
      if (name === "viewport") facts.viewport = value && FUNCTION_KINDS.includes(String(value.kind())) ? "function" : "value";
      if (name === "generateViewport") facts.viewport = "function";
    }
  }
  return facts;
}

function declaredNames(statement: SgNode): [string, SgNode | null, string | null][] {
  const out: [string, SgNode | null, string | null][] = [];
  const decl = statement.field("declaration");
  if (decl) {
    if (decl.kind() === "lexical_declaration" || decl.kind() === "variable_declaration") {
      for (const d of decl.children().filter((n) => n.kind() === "variable_declarator")) {
        const name = d.field("name");
        if (name?.kind() === "identifier") out.push([name.text(), d.field("value"), null]);
        else if (name) {
          // The initializer is the whole object or array, not any one binding.
          // E.g. export const { GET, submit: POST } = handlers.
          for (const bound of bindingNames(name)) out.push([bound, null, null]);
        }
      }
    } else {
      const name = decl.field("name");
      if (name) out.push([name.text(), decl, null]);
    }
    return out;
  }
  for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) {
    const exported = spec.field("alias") ?? spec.field("name");
    if (exported) out.push([exported.text(), null, spec.field("name")?.text() ?? null]);
  }
  return out;
}

function bindingNames(pattern: SgNode): string[] {
  switch (pattern.kind()) {
    case "identifier":
    case "shorthand_property_identifier_pattern":
      return [pattern.text()];
    case "object_pattern":
    case "array_pattern":
    case "rest_pattern":
      return pattern.children().flatMap(bindingNames);
    case "pair_pattern": {
      const value = pattern.field("value");
      return value ? bindingNames(value) : [];
    }
    case "assignment_pattern":
    case "object_assignment_pattern": {
      const left = pattern.field("left");
      return left ? bindingNames(left) : [];
    }
    default:
      return [];
  }
}

function identifierLike(root: SgNode, name: string): SgNode | null {
  return root.find({ rule: { kind: "identifier", regex: `^${name}$` } });
}

/** Parameters of the function a handler export names; null when it isn't a local function. */
function arityOf(root: SgNode, value: SgNode | null, depth = 0): number | null {
  if (!value || depth > 5) return null;
  const fn = functionOf(root, value);
  if (fn) {
    const params = fn.field("parameters") ?? fn.field("parameter");
    if (!params) return 0;
    if (params.kind() === "identifier") return 1;
    return params.children().filter((c) => c.isNamed() && c.kind() !== "comment").length;
  }
  return null;
}

function functionOf(root: SgNode, node: SgNode): SgNode | null {
  if (FUNCTION_KINDS.includes(String(node.kind()))) return node;
  if (node.kind() === "identifier") {
    for (const fn of root.findAll({ rule: { kind: "function_declaration" } })) {
      if (fn.field("name")?.text() === node.text()) return fn;
    }
    for (const d of root.findAll({ rule: { kind: "variable_declarator" } })) {
      if (d.field("name")?.text() === node.text()) {
        const value = d.field("value");
        return value ? functionOf(root, value) : null;
      }
    }
  }
  if (node.kind() === "call_expression") {
    const arg = node.field("arguments")?.children().find((c) => c.isNamed());
    return arg ? functionOf(root, arg) : null;
  }
  return null;
}

function propsOf(fn: SgNode): { props: string[] | null; takesProps: boolean } {
  const params = fn.field("parameters") ?? fn.field("parameter");
  const first = params?.kind() === "identifier" ? params : params?.children().find((c) => c.isNamed());
  if (!first) return { props: null, takesProps: false };
  const pattern = first.field("pattern") ?? first;
  if (pattern.kind() === "object_pattern") {
    const names: string[] = [];
    for (const child of pattern.children()) {
      if (child.kind() === "shorthand_property_identifier_pattern") names.push(child.text());
      else if (child.kind() === "pair_pattern") names.push(child.field("key")!.text());
      else if (child.kind() === "object_assignment_pattern") names.push(child.field("left")!.text());
      else if (child.kind() === "rest_pattern") return { props: null, takesProps: true };
    }
    return { props: names, takesProps: true };
  }
  return { props: null, takesProps: true };
}

export function hasDirective(root: SgNode, directive: string): boolean {
  for (const child of root.children()) {
    if (child.kind() === "comment") continue;
    if (child.kind() !== "expression_statement") return false;
    const expr = child.children()[0];
    if (expr?.kind() !== "string") return false;
    if (unquote(expr.text()) === directive) return true;
  }
  return false;
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

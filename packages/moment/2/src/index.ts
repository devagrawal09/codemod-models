import type { Edit, SgNode } from "codemod/ast-grep";

/** Named syntax nodes in source order, including comments. */
export function walk(root: SgNode): SgNode[] {
  const stack = [root];
  const nodes: SgNode[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    nodes.push(node);
    for (const child of node.children().reverse()) if (child.isNamed()) stack.push(child);
  }
  return nodes;
}

export function literal(node: SgNode | null | undefined): string | null {
  if (node?.kind() !== "string") return null;
  return /^(['"])([^'"\\\r\n]*)\1$/.exec(node.text())?.[2] ?? null;
}

export function argumentsOf(call: SgNode): SgNode[] {
  return named(call.field("arguments"));
}

export function key(node: SgNode): string {
  const { start, end } = node.range();
  return `${start.index}:${end.index}`;
}

function same(a: SgNode | null | undefined, b: SgNode): boolean {
  return !!a && key(a) === key(b);
}

function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((n) => n.isNamed() && n.kind() !== "comment") ?? [];
}

function callModifiers(call: SgNode): boolean {
  return call.children().some((n) => ["optional_chain", "type_arguments", "?."].includes(n.kind()));
}

export function hasComment(node: SgNode): boolean {
  return walk(node).some((n) => n.kind() === "comment");
}

export interface MomentBinding {
  module: string;
  node: SgNode;
  source: SgNode;
  form: "default" | "require" | "other";
  local: SgNode | null;
}

export function isMomentModule(source: string): boolean {
  return source === "moment" || /^(?:moment\/|moment-)/.test(source);
}

/** Root/default imports and standalone const requires, plus opaque module accesses. */
export function findBindings(root: SgNode, nodes = walk(root)): MomentBinding[] {
  const found: MomentBinding[] = [];
  for (const node of nodes) {
    if (node.kind() === "import_statement" || node.kind() === "export_statement") {
      const source = node.field("source");
      const module = literal(source);
      if (!source || !module || !isMomentModule(module)) continue;
      const parts = named(named(node).find((n) => n.kind() === "import_clause"));
      const local = parts.length === 1 && parts[0].kind() === "identifier" ? parts[0]
        : named(parts.find((n) => n.kind() === "namespace_import"))[0] ?? null;
      const simple = module === "moment" && parts.length === 1 && parts[0].kind() === "identifier" && node.kind() === "import_statement"
        && named(node).length === 2 && !node.children().some((n) => n.kind() === "type");
      found.push({ module, source, node, form: simple ? "default" : "other", local });
    } else if (node.kind() === "call_expression" || node.kind() === "import_require_clause") {
      const callee = node.field("function");
      if (node.kind() === "call_expression" && !["require", "import"].includes(callee?.text() ?? "")) continue;
      const args = argumentsOf(node);
      const source = args[0] ?? node.field("source");
      const module = literal(source);
      if (!source || !module || !isMomentModule(module)) continue;
      const decl = node.parent(), stmt = decl?.parent();
      const local = decl?.field("name");
      const simple = module === "moment" && callee?.text() === "require" && args.length === 1
        && !callModifiers(node) && decl?.kind() === "variable_declarator" && same(decl.field("value"), node)
        && local?.kind() === "identifier" && stmt?.kind() === "lexical_declaration"
        && stmt.children().some((n) => n.kind() === "const") && named(stmt).length === 1
        && !decl.field("type") && stmt.parent()?.kind() === "program";
      found.push(simple
        ? { module, source, node: stmt!, form: "require", local: local! }
        : { module, source, node, form: "other", local: local?.kind() === "identifier" ? local : null });
    }
  }
  return found;
}

/** Identifier-like nodes that can introduce a binding or refer to one; not `obj.property`. */
export function isName(node: SgNode): boolean {
  return ["identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern",
    "jsx_identifier"].includes(node.kind());
}

/** Name matches, deliberately including possible writes, shadows and non-call references. */
export function usesOf(binding: MomentBinding, nodes = walk(binding.node.getRoot().root())): SgNode[] {
  const local = binding.local;
  return local ? nodes.filter((n) => isName(n) && n.text() === local.text() && !same(n, local)) : [];
}

export interface MomentMember {
  node: SgNode;
  member: SgNode;
  /** Null for a computed member, e.g. `["format"]`. */
  name: string | null;
  args: SgNode[] | null;
  modified: boolean;
}

export interface MomentCall {
  binding: MomentBinding;
  reference: SgNode;
  factory: SgNode;
  args: SgNode[];
  /** Members of the immediate fluent chain, inner to outer; does not follow assigned values. */
  members: MomentMember[];
  modified: boolean;
}

export function callAt(binding: MomentBinding, reference: SgNode): MomentCall | null {
  const factory = reference.parent();
  if (reference.kind() !== "identifier" || factory?.kind() !== "call_expression"
    || !same(factory.field("function"), reference)) return null;
  const members: MomentMember[] = [];
  let receiver = factory;
  for (;;) {
    const member = receiver.parent();
    if (!member || !["member_expression", "subscript_expression"].includes(member.kind())
      || !same(member.field("object"), receiver)) break;
    const call = member.parent();
    const called = call?.kind() === "call_expression" && same(call.field("function"), member);
    const node = called ? call : member;
    members.push({
      node, member, name: member.field("property")?.text() ?? null,
      args: called ? argumentsOf(call) : null,
      modified: callModifiers(member) || (called && callModifiers(call)),
    });
    if (!called) break;
    receiver = node;
  }
  return { binding, reference, factory, args: argumentsOf(factory), members, modified: callModifiers(factory) };
}

export function findCalls(root: SgNode): MomentCall[] {
  const nodes = walk(root);
  return findBindings(root, nodes).flatMap((binding) => usesOf(binding, nodes)
    .flatMap((ref) => callAt(binding, ref) ?? []));
}

const GLOBAL_MEMBERS = new Set(["locale", "lang", "updateLocale", "defineLocale", "localeData", "langData",
  "fn", "prototype", "now", "updateOffset", "defaultFormat", "defaultFormatUtc"]);

/** Observable, potentially global locale, time or prototype configuration and plugin loads. */
export function configurationOf(root: SgNode, nodes = walk(root), bindings = findBindings(root, nodes)): SgNode[] {
  return bindings.flatMap((binding) => {
    if (binding.module !== "moment") return [binding.node];
    const member = binding.node.parent();
    if (binding.node.kind() === "call_expression" && member
      && (member.kind() === "subscript_expression" || (member.kind() === "member_expression"
        && GLOBAL_MEMBERS.has(member.field("property")?.text() ?? "")))) return [member];
    return usesOf(binding, nodes).flatMap((ref) => {
      const member = ref.parent();
      if (member?.kind() === "member_expression" && same(member.field("object"), ref)
        && GLOBAL_MEMBERS.has(member.field("property")?.text() ?? "")) return [member];
      if (member?.kind() === "subscript_expression" && same(member.field("object"), ref)) return [member];
      return [];
    });
  }).sort((a, b) => a.range().start.index - b.range().start.index);
}

/**
 * Syntactically supported factory inputs. A consumer must verify `Date` is native and
 * apply its own policy for date/locale equivalence and uses of the result.
 */
export function inputOf(call: MomentCall): "now" | "timestamp" | "date-constructor" | "iso-day" | "opaque" {
  if (call.args.length === 0) return "now";
  if (call.args.length !== 1) return "opaque";
  const [arg] = call.args;
  if (arg.kind() === "new_expression" && arg.field("constructor")?.text() === "Date") return "date-constructor";
  if (/^(?:0|-?[1-9]\d{0,14})$/.test(arg.text())) return "timestamp";
  if (/^\d{4}-\d{2}-\d{2}$/.test(literal(arg) ?? "")) return "iso-day";
  return "opaque";
}

/** Replace a recognized binding's entire statement (caller must account for its uses and comments). */
export function replaceBinding(binding: MomentBinding, text: string): Edit {
  if (binding.form === "other") throw new Error("Cannot replace an opaque Moment binding");
  return binding.node.replace(text);
}

import type { SgNode as Node } from "codemod/ast-grep";

export interface LegacyUrlRead {
  node: Node;
  field: string;
  /** The key in `result.query.key` or `result.query["key"]` with `parseQueryString: true`. */
  queryKey?: string;
}

export type LegacyUrlConsumer =
  | { kind: "inline"; reads: [LegacyUrlRead] }
  | { kind: "local"; local: Node; reads: LegacyUrlRead[] }
  | { kind: "destructured"; fields: string[] }
  | { kind: "other" };

export interface LegacyUrlCall {
  node: Node;
  args: Node[];
  /** A plain literal or an earlier, uniquely bound top-level `const` literal. */
  input: string | null;
  /** Missing flags read as false; an expression not spelled `true` or `false` reads as null. */
  parseQueryString: boolean | null;
  slashesDenoteHost: boolean | null;
  /** Calls with optional chaining, type arguments or comments aren't plain. */
  plain: boolean;
  consumer: LegacyUrlConsumer;
}

export type LegacyUrlUse =
  | { kind: "call"; node: Node; call: LegacyUrlCall }
  | { kind: "escape" | "unstable" | "complex"; node: Node; canAnnotate: boolean };

export interface LegacyUrlBinding {
  local: Node;
  declaration: Node;
  statement: Node;
  source: Node;
  form: "namespace" | "import" | "destructure" | "member";
  /** Whether replacing the binding itself can preserve comments and any sibling/rest bindings. */
  replaceable: boolean;
  uses: LegacyUrlUse[];
}

export interface LegacyUrlFacts {
  bindings: LegacyUrlBinding[];
  /** Standalone `require('url').parse` uses, with the require expression as receiver. */
  direct: Array<{ receiver: Node; use: LegacyUrlUse }>;
}

function* walk(root: Node): Iterable<Node> {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    yield node;
    const children = node.children();
    for (let i = children.length - 1; i >= 0; --i) if (children[i]!.isNamed()) stack.push(children[i]!);
  }
}

const named = (n: Node | null | undefined) => n?.children().filter(c => c.isNamed() && c.kind() !== "comment") ?? [];
const same = (a: Node | null | undefined, b: Node) => a?.equals(b) ?? false;
const commentsIn = (n: Node) => [...walk(n)].some(c => c.kind() === "comment");
const plain = (n: Node) => !n.children().some(c => ["optional_chain", "?.", "type_arguments"].includes(c.kind()));

function literal(n: Node | null | undefined): string | null {
  if (!n || !["string", "template_string"].includes(n.kind())) return null;
  const match = /^(['"`])([^\\\r\n]*)\1$/.exec(n.text());
  return match && !(match[1] === "`" && match[2]!.includes("${")) ? match[2]! : null;
}

function urlSource(n: Node | null): n is Node {
  const text = literal(n);
  return n?.kind() === "string" && (text === "url" || text === "node:url");
}

function requireSource(n: Node | null): Node | null {
  if (n?.kind() !== "call_expression" || !plain(n) || n.field("function")?.kind() !== "identifier" ||
      n.field("function")?.text() !== "require") return null;
  const args = named(n.field("arguments"));
  return args.length === 1 && urlSource(args[0] ?? null) ? args[0]! : null;
}

function member(n: Node | null): { receiver: Node; key: string } | null {
  if (!n || !["member_expression", "subscript_expression"].includes(n.kind())) return null;
  const receiver = n.field("object");
  const key = n.kind() === "member_expression" ? n.field("property")?.text() : literal(n.field("index"));
  return receiver && key != null ? { receiver, key } : null;
}

function declares(n: Node): boolean {
  for (let prev = n, p = n.parent(); p; prev = p, p = p.parent()) {
    switch (p.kind()) {
      case "import_specifier": return same(p.field("alias") ?? p.field("name"), prev);
      case "variable_declarator": case "function_declaration": case "function_expression":
      case "generator_function": case "generator_function_declaration": case "class":
      case "class_declaration": case "abstract_class_declaration": case "enum_declaration":
      case "internal_module": case "import_alias": return same(p.field("name"), prev);
      case "arrow_function": case "catch_clause": return same(p.field("parameter"), prev);
      case "for_in_statement":
        return !!(p.field("kind") ?? p.children().find(c => ["const", "let", "var"].includes(c.kind()))) && same(p.field("left"), prev);
      case "namespace_import": case "import_clause": case "formal_parameters": return true;
      case "required_parameter": case "optional_parameter": return same(p.field("pattern"), prev);
      case "assignment_pattern": case "object_assignment_pattern":
        if (!same(p.field("left"), prev)) return false;
        break;
      case "pair_pattern":
        if (!same(p.field("value"), prev)) return false;
        break;
      case "object_pattern": case "array_pattern": case "rest_pattern": break;
      default: return false;
    }
  }
  return false;
}

function written(n: Node): boolean {
  for (let prev = n, p = n.parent(); p; prev = p, p = p.parent()) {
    switch (p.kind()) {
      case "assignment_expression": case "augmented_assignment_expression":
      case "for_in_statement": case "assignment_pattern": return same(p.field("left"), prev);
      case "update_expression": return true;
      case "unary_expression": return p.children()[0]?.text() === "delete";
      case "parenthesized_expression": case "object_pattern": case "pair_pattern": case "array_pattern":
      case "object": case "pair": case "array": case "rest_pattern": case "non_null_expression":
      case "as_expression": case "satisfies_expression": break;
      default: return false;
    }
  }
  return false;
}

function memberWritten(n: Node): boolean {
  return written(n) || (same(member(n.parent())?.receiver, n) && memberWritten(n.parent()!));
}

function usedAsMethod(n: Node): boolean {
  let receiver = n;
  for (let p = n.parent(); p; p = p.parent()) {
    if (p.kind() === "call_expression") return same(p.field("function"), receiver);
    if (!["parenthesized_expression", "non_null_expression", "as_expression", "satisfies_expression"].includes(p.kind())) return p.kind() === "tagged_template";
    receiver = p;
  }
  return false;
}

type References = Map<string, Node[]>;
type Binding = Omit<LegacyUrlBinding, "uses">;
const isConst = (n: Node | null | undefined) => n?.children().some(c => c.kind() === "const") ?? false;

function bindingsIn(root: Node, canRequire: boolean): Binding[] {
  const out: Binding[] = [];
  for (const statement of named(root)) {
    if (statement.kind() === "import_statement") {
      const source = statement.field("source");
      const clause = named(statement).find(n => n.kind() === "import_clause");
      if (!urlSource(source) || !clause || statement.children().some(c => c.kind() === "type")) continue;
      for (const part of named(clause)) {
        const local = part.kind() === "identifier" ? part : part.kind() === "namespace_import" ? named(part)[0] : null;
        if (local?.kind() === "identifier") out.push({ local, declaration: part, statement, source, form: "namespace", replaceable: false });
        if (part.kind() !== "named_imports") continue;
        for (const declaration of named(part)) {
          if (declaration.kind() !== "import_specifier" || declaration.field("name")?.text() !== "parse" ||
              declaration.children().some(c => c.kind() === "type")) continue;
          const local = declaration.field("alias") ?? declaration.field("name");
          if (local?.kind() === "identifier") out.push({ local, declaration, statement, source, form: "import", replaceable: !commentsIn(declaration) });
        }
      }
    }
    if (!canRequire || !isConst(statement)) continue;
    for (const d of named(statement)) {
      const id = d.field("name"), init = d.field("value");
      if (d.kind() !== "variable_declarator" || !id || !init || d.field("type")) continue;
      const source = requireSource(init);
      if (source) {
        if (id.kind() === "identifier") out.push({ local: id, declaration: d, statement, source, form: "namespace", replaceable: false });
        if (id.kind() !== "object_pattern") continue;
        const parts = named(id);
        for (const declaration of parts) {
          const local = declaration.kind() === "shorthand_property_identifier_pattern" ? declaration :
            declaration.kind() === "pair_pattern" && declaration.field("key")?.text() === "parse" ? declaration.field("value") : null;
          if (!local || (local === declaration ? local.text() !== "parse" : local.kind() !== "identifier")) continue;
          out.push({ local, declaration, statement, source, form: "destructure",
            replaceable: !commentsIn(declaration) && !parts.some(p => p.kind() === "rest_pattern") });
        }
        continue;
      }
      const access = member(init);
      const from = access?.key === "parse" ? requireSource(access.receiver) : null;
      if (from && id.kind() === "identifier" && plain(init) && !commentsIn(init)) {
        out.push({ local: id, declaration: d, statement, source: from, form: "member", replaceable: !commentsIn(d) });
      }
    }
  }
  return out;
}

function fieldRead(value: Node, parsedQuery: boolean): LegacyUrlRead | null {
  const node = value.parent(), access = member(node);
  if (!node || !access || !same(access.receiver, value) || !plain(node) || written(node) || usedAsMethod(node) || commentsIn(node)) return null;
  if (parsedQuery && access.key === "query") {
    const outer = node.parent(), child = member(outer);
    if (!outer || !child || !same(child.receiver, node) || !plain(outer) || written(outer) || usedAsMethod(outer) || commentsIn(outer)) return null;
    return { node: outer, field: access.key, queryKey: child.key };
  }
  return { node, field: access.key };
}

function consumerOf(call: Node, parsedQuery: boolean, refs: References): LegacyUrlConsumer {
  const inline = fieldRead(call, parsedQuery);
  if (inline) return { kind: "inline", reads: [inline] };
  const decl = call.parent(), name = decl?.field("name");
  if (decl?.kind() !== "variable_declarator" || !same(decl.field("value"), call) || !name ||
      decl.field("type") || !isConst(decl.parent()) || decl.parent()?.parent()?.kind() === "export_statement") return { kind: "other" };
  if (name.kind() === "object_pattern") {
    const fields = named(name).map(part => part.kind() === "shorthand_property_identifier_pattern" ? part.text() :
      part.kind() === "pair_pattern" && part.field("value")?.kind() === "identifier" ? part.field("key")?.text() : undefined);
    if (fields.length && fields.every((f): f is string => f !== undefined)) return { kind: "destructured", fields };
  }
  if (name.kind() === "identifier") {
    const uses = (refs.get(name.text()) ?? []).filter(n => !same(n, name));
    const reads = uses.map(n => fieldRead(n, parsedQuery));
    if (reads.length && reads.every((r): r is LegacyUrlRead => r !== null) && !uses.some(n => declares(n) || written(n))) {
      return { kind: "local", local: name, reads };
    }
  }
  return { kind: "other" };
}

function staticInput(arg: Node | undefined, call: Node, refs: References): string | null {
  const text = literal(arg);
  if (text !== null || arg?.kind() !== "identifier") return text;
  const uses = refs.get(arg.text()) ?? [];
  const bindings = uses.filter(declares);
  if (bindings.length !== 1 || uses.some(written)) return null;
  const decl = bindings[0]!.parent(), statement = decl?.parent();
  if (decl?.kind() !== "variable_declarator" || !same(decl.field("name"), bindings[0]!) ||
      !isConst(statement) || statement?.parent()?.kind() !== "program" ||
      decl.range().end.index >= call.range().start.index) return null;
  return literal(decl.field("value"));
}

const booleanArg = (n: Node | undefined) => !n || n.kind() === "false" ? false : n.kind() === "true" ? true : null;
const canAnnotate = (n: Node) => ["member_expression", "subscript_expression", "identifier"].includes(n.kind()) &&
  !["export_specifier", "import_specifier", "jsx_opening_element", "jsx_closing_element", "jsx_self_closing_element", "jsx_namespace_name"].includes(n.parent()?.kind() ?? "");

function useOf(ref: Node, refs: References): LegacyUrlUse {
  const call = ref.parent();
  if (call?.kind() === "call_expression" && same(call.field("function"), ref)) {
    const args = named(call.field("arguments")), parseQueryString = booleanArg(args[1]);
    return { kind: "call", node: call, call: { node: call, args, input: staticInput(args[0], call, refs),
      parseQueryString, slashesDenoteHost: booleanArg(args[2]), plain: plain(call) && !commentsIn(call),
      consumer: consumerOf(call, parseQueryString === true, refs) } };
  }
  return { kind: "escape", node: ref, canAnnotate: canAnnotate(ref) };
}

/**
 * Read the legacy `parse` API of Node's `url` and `node:url` built-ins. This is a
 * conservative, file-local reader, not a proof of parser identity across files.
 * It returns only attributable bindings/references, never edits source.
 */
export function legacyUrlFacts(root: Node): LegacyUrlFacts {
  const all = [...walk(root)], refs: References = new Map();
  if (all.some(n => ["ERROR", "with_statement"].includes(n.kind()) ||
      (n.kind() === "identifier" && (n.text() === "eval" || /\\[ux]/.test(n.text()))))) return { bindings: [], direct: [] };
  for (const n of all) {
    if (!["identifier", "type_identifier", "jsx_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"].includes(n.kind())) continue;
    const uses = refs.get(n.text()) ?? [];
    uses.push(n);
    refs.set(n.text(), uses);
  }
  const canRequire = !(refs.get("require") ?? []).some(n => declares(n) || written(n));
  const bindings: LegacyUrlBinding[] = [];
  const detected = bindingsIn(root, canRequire);
  let unstable = false;
  for (const b of detected) {
    const uses = (refs.get(b.local.text()) ?? []).filter(n => !same(n, b.local));
    const ambiguous = ["require", "module", "exports"].includes(b.local.text()) || uses.some(n => declares(n) || written(n));
    if (ambiguous) {
      if (b.form === "namespace") unstable ||= uses.some(n => !declares(n) && (!member(n.parent()) || memberWritten(n.parent()!)));
      continue;
    }
    if (b.form !== "namespace") {
      bindings.push({ ...b, uses: uses.map(n => useOf(n, refs)) });
      continue;
    }
    const accesses = uses.map(ref => ({ ref, node: ref.parent(), access: member(ref.parent()) }));
    const stable = accesses.every(({ ref, node, access }) => node && access && same(access.receiver, ref) && !memberWritten(node));
    unstable ||= !stable;
    bindings.push({ ...b, uses: accesses.flatMap(({ ref, node, access }): LegacyUrlUse[] => {
      if (!node || !access || !same(access.receiver, ref) || access.key !== "parse") return [];
      return [!stable ? { kind: "unstable", node, canAnnotate: !written(node) && canAnnotate(node) } :
        !plain(node) ? { kind: "complex", node, canAnnotate: canAnnotate(node) } : useOf(node, refs)];
    }) });
  }
  const memberStarts = new Set(detected.filter(b => b.form === "member").map(b => b.declaration.field("value")!.range().start.index));
  const trackedSources = new Set(detected.map(b => b.source.range().start.index));
  const direct: LegacyUrlFacts["direct"] = [];
  if (canRequire) for (const node of all) {
    const source = requireSource(node);
    if (source && !trackedSources.has(source.range().start.index)) {
      const parent = node.parent();
      const siblingPattern = parent?.kind() === "variable_declarator" && parent.field("name")?.kind() === "object_pattern";
      const memberUse = same(member(parent)?.receiver, node);
      if (!siblingPattern && !memberUse && parent?.kind() !== "expression_statement") unstable = true;
    }
    const access = member(node);
    if (access && requireSource(access.receiver) && memberWritten(node)) unstable = true;
    if (access?.key !== "parse" || !requireSource(access.receiver) || memberStarts.has(node.range().start.index)) continue;
    const use: LegacyUrlUse = written(node) ? { kind: "unstable", node, canAnnotate: false } :
      !plain(node) || commentsIn(node) ? { kind: "complex", node, canAnnotate: canAnnotate(node) } : useOf(node, refs);
    direct.push({ receiver: access.receiver, use });
  }
  // An observed property write or escape can alter the built-in object consumed
  // by another binding in the same file. Don't convert that file's other uses.
  if (unstable) {
    const disable = (u: LegacyUrlUse): LegacyUrlUse => u.kind === "call" ? { kind: "unstable", node: u.node, canAnnotate: true } : u;
    for (const b of bindings) b.uses = b.uses.map(disable);
    for (const d of direct) d.use = disable(d.use);
  }
  return { bindings, direct };
}

import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl, dataflow, symbols, type FlowMeta } from "codemod/semantic";
import type { Arg, Loc } from "./types.ts";

/** The JavaScript-family languages the resolver reads. */
export type JsLanguage = "typescript" | "tsx" | "javascript";

type Definition = ReturnType<typeof symbols>["definition"];
type Imports = ReturnType<typeof symbols>["imports"];
type Callers = ReturnType<typeof callGraph>["callers"];
type Flow = ReturnType<typeof dataflow>;

/** The lookups of one language, made once per file. */
export interface Lookups {
  language: JsLanguage;
  definition: Definition;
  /** The repository's own modules a file imports, by file root. */
  imports: Imports;
  /** Who calls a function, with the call site. */
  callers: Callers;
  flow: Flow;
  /** Extra sources for context reads, proven by the workflow's framework models. */
  contextSources?: Flow["sources"];
}

/** The lookups a file's resolution needs. */
export function lookupsFor(language: JsLanguage): Lookups {
  const lookups = symbols(language);
  return { language, definition: lookups.definition, imports: lookups.imports, callers: callGraph(language).callers, flow: dataflow(language) };
}

/** A node's file (relative to the target) and 1-based line. */
export const loc = (node: SgNode): Loc => ({ file: node.getRoot().relativeFilename(), line: node.range().start.line + 1 });

const IDENT = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;

/** The text when it is a plain dotted name of at most 80 characters, else null: nothing else of the target's text is copied. */
export const ident = (text: string | null | undefined): string | null => (text && text.length <= 80 && IDENT.test(text) ? text : null);

/** A string literal's value (also a template without substitutions), or null. */
export function strVal(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return node.text().slice(1, -1);
  if (node.kind() === "template_string" && !node.text().includes("${")) return node.text().slice(1, -1);
  return null;
}

/** A plain integer literal's value, or null. */
export const numVal = (node: SgNode | null | undefined): number | null => (node && node.kind() === "number" && /^[\d_]+$/.test(node.text()) ? Number(node.text().replace(/_/g, "")) : null);

/** A node's named children, comments left out. */
export const named = (node: SgNode | null | undefined): SgNode[] => (node?.children() ?? []).filter((child) => child.isNamed() && child.kind() !== "comment");

/** Whether a call is a tagged template (`sql\`select ${x}\``). */
export const isTagged = (call: SgNode): boolean => call.field("arguments")?.kind() === "template_string";

/** A call's or `new`'s argument nodes. A tagged template has one: the template. */
export const args = (call: SgNode): SgNode[] => (isTagged(call) ? [call.field("arguments")!] : named(call.field("arguments")));

/** Function-like node kinds. */
export const FN_KINDS = new Set(["function_declaration", "function_expression", "function", "arrow_function", "method_definition", "generator_function_declaration"]);

/** The innermost function around a node, or null at module level. */
export const enclosingFn = (node: SgNode): SgNode | null => node.ancestors().find((a) => FN_KINDS.has(String(a.kind()))) ?? null;

const WRAPPERS = ["await_expression", "parenthesized_expression", "as_expression", "non_null_expression", "satisfies_expression", "type_assertion"];

/** The expression under `await`, parentheses and type assertions. */
export function unwrap(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current && WRAPPERS.includes(String(current.kind()))) current = named(current)[0] ?? null;
  return current;
}

/** `a.b.c(...)` as its root `a` and members `[b, c]`. The root may be an identifier, a call, `this`, or anything else. */
export function calleeChain(fn: SgNode): { root: SgNode | null; members: string[] } {
  const members: string[] = [];
  let node: SgNode | null = fn;
  while (node && node.kind() === "member_expression") {
    members.unshift(node.field("property")?.text() ?? "?");
    node = unwrap(node.field("object"));
  }
  return { root: node, members };
}

const isPromisify = (call: SgNode | null | undefined) => call?.kind() === "call_expression" && /^(util\.)?promisify$/.test(call.field("function")?.text() ?? "");
const isModuleCall = (call: SgNode | null | undefined) => call?.kind() === "call_expression" && ["require", "import"].includes(call.field("function")?.text() ?? "");

/** An export path with members appended: the namespace and the default export add nothing of their own. */
export const joinPath = (imported: string, members: string[]): string => (imported === "*" || imported === "default" ? members.join(".") || imported : [imported, ...members].join("."));

/** What an identifier means. */
export type Resolution =
  | { status: "module"; module: string; imported: string; via: "import" | "require" | "re-export" | "dynamic-import" | "global"; definedAt: Loc }
  | { status: "local"; definedAt: Loc; declKind: string; node: SgNode }
  | { status: "unresolved"; reason: string };

const GLOBAL_ROOTS = new Set(["globalThis", "window", "self", "global"]);

/** The key a destructuring pattern picks at this definition (`{ sign }`, `{ sign: s }`), or null. */
function pickedKey(chain: SgNode[]): string | null {
  const pair = chain.find((a) => a.kind() === "pair_pattern");
  if (pair) return pair.field("key")?.text() ?? null;
  const short = chain.find((a) => a.kind() === "shorthand_property_identifier_pattern");
  return short ? short.text() : null;
}

/**
 * What an identifier means: a module export (through aliases, namespace and default imports,
 * `require`, dynamic `import`, `promisify` and re-exports in the repository), a declaration
 * of the repository, or unknown. `globals` are names a platform puts in scope without an import.
 */
export function resolveIdent(id: SgNode, definition: Definition, globals: ReadonlySet<string>, depth = 0): Resolution {
  const def = definition.get(id)?.[0];
  if (!def) {
    if (globals.has(id.text())) return { status: "module", module: "global", imported: id.text(), via: "global", definedAt: loc(id) };
    return { status: "unresolved", reason: "symbols.definition gave no edge" };
  }
  const chain = [def.node, ...def.node.ancestors()];
  const here = loc(def.node);
  const imp = chain.find((a) => a.kind() === "import_statement");
  if (imp) {
    const module = strVal(imp.field("source")) ?? "?";
    const spec = chain.find((a) => a.kind() === "import_specifier");
    const ns = chain.some((a) => a.kind() === "namespace_import");
    const imported = spec ? spec.field("name")?.text() ?? "?" : ns ? "*" : "default";
    return { status: "module", module, imported, via: depth ? "re-export" : "import", definedAt: here };
  }
  const exp = chain.find((a) => a.kind() === "export_statement" && a.field("source"));
  if (exp) {
    const module = strVal(exp.field("source")) ?? "?";
    const spec = chain.find((a) => a.kind() === "export_specifier");
    const imported = spec ? spec.field("name")?.text() ?? "?" : def.exportName ?? "*";
    return { status: "module", module, imported, via: "re-export", definedAt: here };
  }
  const decl = chain.find((a) => a.kind() === "variable_declarator");
  const value = unwrap(decl?.field("value"));
  if (decl && value && isModuleCall(value)) {
    const callee = value.field("function")!.text();
    const module = strVal(args(value)[0]) ?? "?";
    const picked = pickedKey(chain);
    const imported = picked ?? (decl.field("name")?.kind() === "object_pattern" ? id.text() : callee === "import" ? "*" : "default");
    return { status: "module", module, imported, via: callee === "require" ? "require" : "dynamic-import", definedAt: here };
  }
  const target = decl && isPromisify(value) ? unwrap(args(value!)[0]) : value;
  if (decl && target && depth < 4 && (target.kind() === "identifier" || target.kind() === "member_expression")) {
    const { root, members } = calleeChain(target);
    if (root?.kind() === "identifier") {
      const picked = pickedKey(chain);
      const path = [...members, ...(picked ? [picked] : [])];
      if (GLOBAL_ROOTS.has(root.text()) && !definition.get(root)?.length && path.length && globals.has(path[0]!)) {
        return { status: "module", module: "global", imported: path.join("."), via: "global", definedAt: here };
      }
      const inner = resolveIdent(root, definition, globals, depth + 1);
      if (inner.status === "module") return { ...inner, imported: joinPath(inner.imported, path) };
    }
  }
  if (decl && value?.kind() === "member_expression" && depth < 4) {
    const { root, members } = calleeChain(value);
    if (root && isModuleCall(root)) {
      const picked = pickedKey(chain);
      return { status: "module", module: strVal(args(root)[0]) ?? "?", imported: [...members, ...(picked ? [picked] : [])].join("."), via: "require", definedAt: here };
    }
  }
  const parameters = chain.findIndex((a) => a.kind() === "formal_parameters");
  const firstFn = chain.findIndex((a) => FN_KINDS.has(String(a.kind())));
  const lone = def.node.parent()?.kind() === "arrow_function" && def.node.parent()!.field("parameter")?.equals(def.node);
  if (lone || (parameters >= 0 && (firstFn < 0 || parameters < firstFn))) {
    const parameter = lone ? def.node : chain[parameters - 1] ?? def.node;
    return { status: "local", definedAt: here, declKind: "parameter", node: parameter };
  }
  const declNode = chain.find((a) => FN_KINDS.has(String(a.kind())) || a.kind() === "variable_declarator" || a.kind() === "class_declaration" || a.kind() === "required_parameter" || a.kind() === "optional_parameter") ?? def.node;
  return { status: "local", definedAt: here, declKind: String(declNode.kind()), node: declNode };
}

/** A resolved callee: the module and export path when it starts at a module, else what the root is. */
export interface CalleeResolution {
  /** The last name of the callee (`query` in `pool.query`). */
  name: string;
  /** The export path, members included (`subtle.sign`), when the root is a module binding. */
  path: string;
  members: string[];
  root: SgNode;
  resolution: Resolution;
}

/** The callee of a call or `new`, resolved. Null when the callee does not start at a name or a module call. */
export function resolveCall(call: SgNode, definition: Definition, globals: ReadonlySet<string>): CalleeResolution | null {
  const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
  if (!fn) return null;
  const { root, members } = calleeChain(fn);
  if (!root) return null;
  if (isModuleCall(root)) {
    const module = strVal(args(root)[0]) ?? "?";
    const via = root.field("function")!.text() === "require" ? "require" : "dynamic-import";
    return { name: members.at(-1) ?? "?", path: members.join(".") || "default", members, root, resolution: { status: "module", module, imported: "*", via, definedAt: loc(root) } };
  }
  if (isPromisify(root) && members.length === 0) {
    const inner = unwrap(args(root)[0]);
    if (!inner) return null;
    const chain = calleeChain(inner);
    if (chain.root?.kind() !== "identifier") return null;
    const resolution = resolveIdent(chain.root, definition, globals);
    const name = chain.members.at(-1) ?? chain.root.text();
    return { name, path: resolution.status === "module" ? joinPath(resolution.imported, chain.members) : name, members: chain.members, root: chain.root, resolution };
  }
  if (root.kind() !== "identifier") return null;
  const name = members.at(-1) ?? root.text();
  if (GLOBAL_ROOTS.has(root.text()) && !definition.get(root)?.length && members.length && globals.has(members[0]!)) {
    return { name, path: members.join("."), members, root, resolution: { status: "module", module: "global", imported: members[0]!, via: "global", definedAt: loc(root) } };
  }
  const resolution = resolveIdent(root, definition, globals);
  if (resolution.status === "module") return { name, path: joinPath(resolution.imported, members), members, root, resolution };
  return { name, path: members.join(".") || root.text(), members, root, resolution };
}

/** A `const` name as the literal, object or array it is initialised with, in this file or (through symbols) another. */
export function constValue(node: SgNode | null | undefined, definition: Definition, depth = 0): SgNode | null {
  const current = unwrap(node);
  if (!current) return null;
  if (current.kind() !== "identifier" && current.kind() !== "shorthand_property_identifier") return current;
  if (depth > 4) return null;
  const def = definition.get(current)?.[0];
  if (!def) return null;
  const decl = [def.node, ...def.node.ancestors()].find((a) => a.kind() === "variable_declarator");
  const lexical = decl?.parent();
  if (!decl || lexical?.kind() !== "lexical_declaration" || !/^const\b/.test(lexical.text())) return null;
  if (decl.field("name")?.kind() !== "identifier") return null;
  const value = unwrap(decl.field("value"));
  if (!value) return null;
  if (value.kind() === "identifier") return constValue(value, definition, depth + 1);
  return ["string", "template_string", "number", "object", "array", "null", "true", "false"].includes(String(value.kind())) ? value : null;
}

/** The value of `key` in an object literal (or a `const` holding one), or null. */
export function optionValue(objectNode: SgNode | null | undefined, key: string, definition: Definition): SgNode | null {
  const object = constValue(objectNode, definition);
  if (!object || object.kind() !== "object") return null;
  const resolved = (value: SgNode | null | undefined) => {
    const constant = value ? constValue(value, definition) : null;
    return constant && (constant.kind() === "array" || constant.kind() === "object") ? constant : value ?? null;
  };
  for (const child of object.children()) {
    if (child.kind() === "pair" && child.field("key")?.text().replace(/^["']|["']$/g, "") === key) return resolved(child.field("value"));
    if (child.kind() === "shorthand_property_identifier" && child.text() === key) return resolved(child);
  }
  return null;
}

/** The calls chained on a call's result (`new SignJWT(p).setProtectedHeader(h).sign(k)`), and the first one named `method`. */
export function chainCalls(start: SgNode, method: string): { call: SgNode | null; all: SgNode[] } {
  const all: SgNode[] = [];
  let hit: SgNode | null = null;
  for (let node: SgNode | null = start; node; ) {
    const parent: SgNode | null = node.parent();
    const next: SgNode | null = parent?.kind() === "member_expression" && parent.field("object")?.equals(node) ? parent : parent && WRAPPERS.includes(String(parent.kind())) ? parent : null;
    if (!next) break;
    if (next.kind() !== "member_expression") {
      node = next;
      continue;
    }
    const call: SgNode | null = next.parent();
    if (call?.kind() !== "call_expression" || !call.field("function")?.equals(next)) break;
    all.push(call);
    if (next.field("property")?.text() === method && !hit) hit = call;
    node = call;
  }
  return { call: hit, all };
}

/**
 * The node an `Arg` selects on a call, or null. A position that holds an object literal is not
 * selected by its number when `siblings` also select an option at that position: the object is
 * a carrier, and the option inside it is the value.
 */
export function argNode(call: SgNode, arg: Arg, definition: Definition, siblings: readonly Arg[] = []): SgNode | null {
  if (typeof arg === "number") {
    const node = unwrap(args(call)[arg]);
    if (!node) return null;
    const carrier = siblings.some((other) => typeof other === "object" && !("chain" in other) && other.arg === arg);
    if (carrier && constValue(node, definition)?.kind() === "object") return null;
    return node;
  }
  const options = Array.isArray(arg.option) ? arg.option : arg.option === undefined ? [] : [arg.option];
  let base: SgNode | null;
  if ("chain" in arg) {
    const chained = chainCalls(call, arg.chain).call;
    base = chained ? unwrap(args(chained)[arg.arg]) : null;
  } else base = unwrap(args(call)[arg.arg]);
  for (const key of options) base = optionValue(base, key, definition);
  return base;
}

/** One step of a traced value. */
export interface Hop extends Loc {
  kind: string;
  via?: string;
  name?: string | null;
}

/** Where a value comes from. `values` holds literal text: a caller must allow-list it before it leaves the process. */
export interface ValueTrace {
  status: "literal" | "dataflow" | "ambiguous" | "unresolved" | "absent" | "null";
  values: (string | null)[];
  hops: Hop[];
  terminals: Hop[];
}

const dedupe = <T,>(items: T[]): T[] => [...new Map(items.map((item) => [JSON.stringify(item), item])).values()];

/** Where a value comes from: a literal, a `const` (here or imported), or a backward crawl through dataflow. */
export async function traceValue(node: SgNode | null | undefined, lookups: Lookups): Promise<ValueTrace> {
  const empty = { values: [], hops: [], terminals: [] };
  if (!node) return { status: "absent", ...empty };
  if (node.kind() === "identifier") {
    const constant = constValue(node, lookups.definition);
    if (constant && strVal(constant) !== null) {
      return { status: "dataflow", values: [strVal(constant)], hops: [{ ...loc(node), kind: "reference", via: "symbols.definition" }, { ...loc(constant), kind: "literal", via: "const" }], terminals: [] };
    }
  }
  if (node.kind() === "null" || node.kind() === "undefined" || node.text() === "undefined") return { status: "null", ...empty };
  if (strVal(node) !== null) return { status: "literal", values: [strVal(node)], hops: [{ ...loc(node), kind: "literal" }], terminals: [] };
  let reached;
  try {
    reached = await crawl<FlowMeta>([lookups.flow.sources, lookups.flow.returns], node, { maxDepth: 12, maxSteps: 20_000 });
  } catch {
    return { status: "unresolved", values: [], hops: [], terminals: [{ ...loc(node), kind: "crawl-limit", name: null }] };
  }
  const fromKeys = new Set<string>();
  for (const [, edge] of reached) if (edge) fromKeys.add(edge.from.key());
  const pathOf = (start: SgNode) => {
    const hops: Hop[] = [];
    for (let current: SgNode | undefined = start; current; ) {
      const edge = reached.get(current);
      const hop: Hop = { ...loc(current), kind: edge ? edge.kind : "start" };
      if (edge) hop.via = edge.crossing ? `${edge.via} (${edge.crossing})` : edge.via;
      hops.unshift(hop);
      current = edge ? edge.from : undefined;
    }
    return hops;
  };
  const literals: SgNode[] = [];
  const terminals: Hop[] = [];
  const rejected: Hop[] = [];
  for (const [reachedNode, edge] of reached) {
    if (!edge) continue;
    if (edge.kind === "literal" && strVal(reachedNode) !== null) {
      if (!pathOf(reachedNode).some((hop) => hop.via === "argument")) literals.push(reachedNode);
      else {
        let call: SgNode | undefined = reachedNode;
        while (call && reached.get(call)?.kind !== "call") call = reached.get(call)?.from;
        const callEdge = call ? reached.get(call) : null;
        rejected.push(call && callEdge ? { ...loc(call), kind: "call", name: ident(callEdge.name) } : { ...loc(reachedNode), kind: "literal" });
      }
    } else if (edge.boundary && !fromKeys.has(reachedNode.key())) terminals.push({ ...loc(reachedNode), kind: edge.kind, via: edge.via, name: ident(edge.name) });
  }
  if (literals.length === 0) for (const hop of rejected) terminals.push(hop);
  const hops: Hop[] = literals[0] ? pathOf(literals[0]) : [];
  const values = [...new Set(literals.map((literal) => strVal(literal)))].sort() as string[];
  const status = literals.length === 0 ? "unresolved" : terminals.length > 0 || values.length > 1 ? "ambiguous" : "dataflow";
  return { status, values, hops, terminals: dedupe(terminals) };
}

/** A node's declared type name (`db: Pool`, `private pool: Pool`), as the type's identifier node, or null. */
export function declaredType(decl: SgNode | null | undefined): SgNode | null {
  let type = decl?.field("type") ?? decl?.children().find((child) => child.kind() === "type_annotation") ?? null;
  while (type && ["type_annotation", "parenthesized_type", "generic_type"].includes(String(type.kind()))) {
    type = type.kind() === "generic_type" ? type.field("name") : named(type)[0] ?? null;
  }
  // `Key | Other`, `Key[]`, and the arguments of `Container<Key>` do not
  // establish that a value is a Key.
  return type?.kind() === "type_identifier" || type?.kind() === "nested_type_identifier" ? type : null;
}

/**
 * In a class, every value `this.<name>` (or `this.#name`) may hold: the field's initializer, each
 * value assigned to it in any method (the constructor included), and the parameter itself when a
 * constructor parameter property declares it. `decl` is the declaration that carries a type.
 */
export function fieldValues(member: SgNode): { values: SgNode[]; decl: SgNode | null } {
  const name = member.field("property")?.text();
  const body = member.ancestors().find((a) => a.kind() === "class_body");
  if (!name || !body) return { values: [], decl: null };
  const values: SgNode[] = [];
  let decl: SgNode | null = null;
  const ofKind = (kind: string): SgNode[] => {
    try {
      return body.findAll({ rule: { kind } });
    } catch {
      return [];
    }
  };
  for (const field of [...ofKind("public_field_definition"), ...ofKind("field_definition")]) {
    if ((field.field("name") ?? field.field("property"))?.text() !== name) continue;
    decl = field;
    const value = unwrap(field.field("value"));
    if (value) values.push(value);
  }
  for (const assignment of body.findAll({ rule: { kind: "assignment_expression" } })) {
    const left = unwrap(assignment.field("left"));
    if (left?.kind() !== "member_expression" || unwrap(left.field("object"))?.kind() !== "this" || left.field("property")?.text() !== name) continue;
    const value = unwrap(assignment.field("right"));
    if (value) values.push(value);
  }
  for (const parameter of [...ofKind("required_parameter"), ...ofKind("optional_parameter")]) {
    const pattern = parameter.field("pattern") ?? parameter.field("name");
    if (pattern?.text() !== name || !parameter.children().some((child) => child.kind() === "accessibility_modifier" || child.text() === "readonly")) continue;
    decl ??= parameter;
    values.push(pattern);
  }
  return { values, decl };
}

/** In a class, what `this.<name>` holds: the first value found for it, and the declaration that carries its type. */
export function thisMember(member: SgNode): { value: SgNode | null; decl: SgNode | null } {
  const { values, decl } = fieldValues(member);
  return { value: values[0] ?? null, decl };
}

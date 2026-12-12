import type { SgNode } from "codemod/ast-grep";

/** The module this model reads. */
export const MODULE = "node-fetch";

/** Options node-fetch 3 reads beyond the Fetch standard's (it ignores most standard ones it doesn't implement). */
export const EXTRA_OPTIONS = ["agent", "compress", "follow", "size", "highWaterMark", "insecureHTTPParser"] as const;
/** The Fetch standard's request options node-fetch 3 implements. */
export const STANDARD_OPTIONS = ["method", "headers", "body", "redirect", "signal", "referrer", "referrerPolicy"] as const;
/** Response members that are node-fetch's own, not the Fetch standard's: `body` is a Node.js Readable, `buffer()` is deprecated, `headers.raw()`. */
export const RESPONSE_EXTRAS = ["buffer", "size", "headers.raw"] as const;
/** The named exports. */
export const EXPORTS = ["Headers", "Request", "Response", "FormData", "Blob", "File", "fileFrom", "fileFromSync", "blobFrom", "blobFromSync", "AbortError", "FetchError", "isRedirect"] as const;

/**
 * How a file reaches node-fetch:
 * - `import-default`: `import fetch from "node-fetch"` (with `named` imports too when present)
 * - `import-namespace`, `import-named`: `import * as nf`, `import { Headers }`
 * - `import-side-effect`: `import "node-fetch"`
 * - `require`: `const fetch = require("node-fetch")`; `require-default`: `const fetch = require("node-fetch").default`
 * - `require-inline`: any other `require("node-fetch")`
 * - `reexport`, `dynamic-import`, `import-type`
 */
export type BindingForm = "import-default" | "import-namespace" | "import-named" | "import-side-effect" | "require" | "require-default" | "require-inline" | "reexport" | "dynamic-import" | "import-type";

export interface NodeFetchBinding {
  form: BindingForm;
  /** The local name of the fetch function (`import-default`, `require`, `require-default`) or the namespace. */
  name: SgNode | null;
  /** Named imports beside a default one, or of `import-named`. */
  named: string[];
  /** The import or export statement, or the require / import() call. */
  node: SgNode;
  /** The top-level statement that holds it. */
  statement: SgNode;
  /** One plain top-level `import x from` or `const x = require(...)[.default]`: one name, no comment, no type annotation. */
  simple: boolean;
}

/** One call of the fetch function through a binding. */
export interface NodeFetchCall {
  node: SgNode;
  binding: NodeFetchBinding;
  ref: SgNode;
  args: SgNode[];
  url: SgNode | null;
  /** The second argument as passed. */
  init: SgNode | null;
  /** The init object's plain `key: value` pairs by key, or null (a variable, spreads, computed keys). */
  options: Map<string, SgNode> | null;
  /** The keys of `options` that are node-fetch's own (`agent`, `compress`, ...). */
  extraOptions: string[];
  /** How the response is reached: `(await f(...))`, `const res = await f(...)`, `f(...).then(res => ...)`, or `other`. */
  response: { via: "await-expression" | "await-const" | "then" | "other"; node: SgNode | null; name: SgNode | null };
}

const named = (node: SgNode | null | undefined): SgNode[] => node?.children().filter((c) => c.isNamed()) ?? [];
const plain = (node: SgNode | null | undefined): boolean => !!node && !node.children().some((c) => ["optional_chain", "?.", "type_arguments"].includes(c.kind()));
const hasComment = (node: SgNode): boolean => !!node.find({ rule: { kind: "comment" } });

/** A plain string literal's value (no escapes), or null. */
export function literal(node: SgNode | null | undefined): string | null {
  if (node?.kind() !== "string") return null;
  const match = /^(?:'([^'\\\r\n]*)'|"([^"\\\r\n]*)")$/.exec(node.text());
  return match?.[1] ?? match?.[2] ?? null;
}

function topLevel(node: SgNode): SgNode {
  let current = node;
  for (let parent = current.parent(); parent && parent.kind() !== "program"; parent = parent.parent()) current = parent;
  return current;
}

function requireCall(node: SgNode | null | undefined, fn: "require" | "import"): boolean {
  if (node?.kind() !== "call_expression" || node.field("function")?.text() !== fn) return false;
  const args = named(node.field("arguments"));
  return args.length === 1 && literal(args[0]) === MODULE;
}

function constDeclarator(statement: SgNode): SgNode | null {
  if (statement.kind() !== "lexical_declaration" || !statement.children().some((c) => c.kind() === "const")) return null;
  const parts = named(statement);
  return parts.length === 1 && parts[0]!.kind() === "variable_declarator" ? parts[0]! : null;
}

/** Every place the file reaches node-fetch, in source order. */
export function findBindings(root: SgNode): NodeFetchBinding[] {
  const file = root.getRoot().root();
  const bindings: NodeFetchBinding[] = [];
  for (const statement of file.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    if (literal(statement.field("source")) !== MODULE) continue;
    const base = { node: statement, statement: topLevel(statement), named: [] as string[], name: null as SgNode | null, simple: false };
    if (statement.kind() === "export_statement") {
      bindings.push({ ...base, form: "reexport" });
      continue;
    }
    if (statement.children().some((c) => c.kind() === "type")) {
      bindings.push({ ...base, form: "import-type" });
      continue;
    }
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    if (!clause) {
      bindings.push({ ...base, form: "import-side-effect" });
      continue;
    }
    const parts = named(clause);
    const names = parts.filter((p) => p.kind() === "named_imports").flatMap((p) => named(p).map((s) => s.field("name")?.text() ?? s.text()));
    const def = parts.find((p) => p.kind() === "identifier") ?? null;
    const ns = parts.find((p) => p.kind() === "namespace_import");
    if (def) bindings.push({ ...base, form: "import-default", name: def, named: names, simple: parts.length === 1 && named(statement).length === 2 && !hasComment(statement) });
    else if (ns) bindings.push({ ...base, form: "import-namespace", name: named(ns).find((c) => c.kind() === "identifier") ?? null });
    else bindings.push({ ...base, form: "import-named", named: names });
  }
  for (const call of file.findAll({ rule: { kind: "call_expression" } })) {
    if (requireCall(call, "import")) {
      bindings.push({ form: "dynamic-import", name: null, named: [], node: call, statement: topLevel(call), simple: false });
      continue;
    }
    if (!requireCall(call, "require")) continue;
    const parent = call.parent();
    const viaDefault = parent?.kind() === "member_expression" && parent.field("object")?.equals(call) && parent.field("property")?.text() === "default" && plain(parent);
    const value = viaDefault ? parent! : call;
    const declarator = value.parent();
    const name = declarator?.kind() === "variable_declarator" && declarator.field("value")?.equals(value) ? declarator.field("name") : null;
    if (name?.kind() !== "identifier" || !plain(call)) {
      bindings.push({ form: "require-inline", name: null, named: [], node: call, statement: topLevel(call), simple: false });
      continue;
    }
    const statement = declarator!.parent()!;
    const simple = statement.parent()?.kind() === "program" && !!constDeclarator(statement)?.equals(declarator!) && !declarator!.field("type") && !hasComment(statement);
    bindings.push({ form: viaDefault ? "require-default" : "require", name, named: [], node: call, statement: topLevel(call), simple });
  }
  return bindings.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

const REF_KINDS = ["identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"];

/** Every identifier in the file named `name`'s text, except `name` itself: by name, not scope, so shadowing locals show up too. */
export function sameNamed(name: SgNode): SgNode[] {
  return name
    .getRoot()
    .root()
    .findAll({ rule: { any: REF_KINDS.map((kind) => ({ kind })) } })
    .filter((n) => n.text() === name.text() && !n.equals(name));
}

/** The uses of a binding's name (see `sameNamed`). */
export function usesOf(binding: NodeFetchBinding): SgNode[] {
  return binding.name ? sameNamed(binding.name) : [];
}

function plainObject(node: SgNode | null | undefined): Map<string, SgNode> | null {
  if (node?.kind() !== "object") return null;
  const props = new Map<string, SgNode>();
  for (const p of named(node)) {
    if (p.kind() !== "pair") return null;
    const key = p.field("key");
    const value = p.field("value");
    const name = key?.kind() === "property_identifier" ? key.text() : literal(key);
    if (name === null || !value || props.has(name)) return null;
    props.set(name, value);
  }
  return props;
}

function arrowParameter(arrow: SgNode): SgNode | null {
  const params = named(arrow.field("parameters"));
  let param = arrow.field("parameter") ?? (params.length === 1 ? params[0]! : null);
  if (param?.kind() === "required_parameter" && !param.field("type") && !param.field("value")) param = param.field("pattern");
  return param?.kind() === "identifier" ? param : null;
}

function responseOf(call: SgNode): NodeFetchCall["response"] {
  const outer = call.parent();
  if (outer?.kind() === "await_expression") {
    const next = outer.parent();
    if (next?.kind() === "parenthesized_expression") return { via: "await-expression", node: next, name: null };
    const name = next?.kind() === "variable_declarator" ? next.field("name") : null;
    if (name?.kind() === "identifier" && !next!.field("type") && constDeclarator(next!.parent()!)?.equals(next!) && next!.parent()?.parent()?.kind() !== "export_statement") {
      return { via: "await-const", node: next, name };
    }
    return { via: "other", node: null, name: null };
  }
  const then = outer?.kind() === "member_expression" && outer.field("object")?.equals(call) && plain(outer) ? outer : null;
  const operation = then?.field("property")?.text() === "then" ? then.parent() : null;
  if (operation?.kind() === "call_expression" && operation.field("function")?.equals(then!) && plain(operation)) {
    const args = named(operation.field("arguments"));
    if (args.length === 1 && args[0]!.kind() === "arrow_function") {
      const name = arrowParameter(args[0]!);
      if (name && args[0]!.field("body")) return { via: "then", node: args[0]!, name };
    }
  }
  return { via: "other", node: null, name: null };
}

/** The call `ref` (a use of `binding`) makes, or null when `ref` isn't called directly. */
export function callAt(ref: SgNode, binding: NodeFetchBinding): NodeFetchCall | null {
  const call = ref.parent();
  if (call?.kind() !== "call_expression" || !call.field("function")?.equals(ref) || !plain(call)) return null;
  const args = named(call.field("arguments"));
  const init = args[1] ?? null;
  const options = init ? plainObject(init) : new Map<string, SgNode>();
  const extra = new Set<string>(EXTRA_OPTIONS);
  return { node: call, binding, ref, args, url: args[0] ?? null, init, options, extraOptions: options ? [...options.keys()].filter((k) => extra.has(k)) : [], response: responseOf(call) };
}

/** Every call through the file's named bindings, in source order. */
export function findCalls(root: SgNode, bindings: NodeFetchBinding[] = findBindings(root)): NodeFetchCall[] {
  const calls: NodeFetchCall[] = [];
  for (const binding of bindings) {
    if (!["import-default", "require", "require-default"].includes(binding.form)) continue;
    for (const ref of usesOf(binding)) {
      const call = root.contains(ref) ? callAt(ref, binding) : null;
      if (call) calls.push(call);
    }
  }
  return calls.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/**
 * The nodes that read the response of `call`: the `(await f(...))` expression, or every identifier named like the
 * response (`const res = await f(...)`, `.then(res => ...)`). By name, not scope, like `usesOf`. Null when the
 * response isn't reached in one of those ways.
 */
export function responseUses(call: NodeFetchCall): SgNode[] | null {
  const { via, node, name } = call.response;
  if (via === "await-expression") return [node!];
  if (via === "other" || !name) return null;
  return sameNamed(name);
}

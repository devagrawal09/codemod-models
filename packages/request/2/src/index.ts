import type { Edit, SgNode } from "codemod/ast-grep";

/** The modules this model reads: `request` and its promise wrappers, which take the same options. */
export const MODULES = ["request", "request-promise", "request-promise-native"] as const;
export type RequestModule = (typeof MODULES)[number];

/** request's documented options, and the ones request-promise adds. */
export const OPTIONS = [
  "uri", "url", "baseUrl", "method", "headers", "qs", "qsParseOptions", "qsStringifyOptions", "useQuerystring",
  "body", "form", "formData", "multipart", "preambleCRLF", "postambleCRLF", "json", "jsonReviver", "jsonReplacer",
  "auth", "oauth", "hawk", "aws", "httpSignature", "followRedirect", "followAllRedirects", "followOriginalHttpMethod",
  "maxRedirects", "removeRefererHeader", "encoding", "gzip", "jar", "agent", "agentClass", "agentOptions", "forever",
  "pool", "timeout", "localAddress", "proxy", "strictSSL", "tunnel", "proxyHeaderWhiteList", "proxyHeaderExclusiveList",
  "time", "har", "callback", "cert", "key", "passphrase", "ca", "rejectUnauthorized",
] as const;
/** Options only request-promise reads. */
export const PROMISE_OPTIONS = ["simple", "resolveWithFullResponse", "transform", "transform2xxOnly"] as const;

/** The HTTP verb each method shortcut sends. */
export const VERBS: Readonly<Record<string, string>> = { get: "GET", post: "POST", put: "PUT", patch: "PATCH", del: "DELETE", delete: "DELETE", head: "HEAD", options: "OPTIONS" };
/** The other members of the request function. */
export const MEMBERS = ["defaults", "jar", "cookie", "forever", "initParams", "debug", "Request"] as const;

/**
 * How a file reaches one of the modules:
 * - `import-default`: `import request from "request"`
 * - `import-namespace`, `import-named`: `import * as r`, `import { get }`
 * - `require`: `const request = require("request")`, a simple binding
 * - `require-inline`: any other `require("request")` (`require("request").defaults(...)`, destructuring, ...)
 * - `reexport`: `export ... from "request"`
 * - `dynamic-import`: `import("request")`
 * - `import-type`: `import type ...`
 * - `defaults`: `const r = request.defaults({...})` on a binding above, a request function of its own
 */
export type BindingForm = "import-default" | "import-namespace" | "import-named" | "require" | "require-inline" | "reexport" | "dynamic-import" | "import-type" | "defaults";

export interface RequestBinding {
  module: RequestModule;
  form: BindingForm;
  /** Whether calls return promises (request-promise variants), or a `Request` stream that takes a callback (request). */
  promise: boolean;
  /** The local name, for `import-default`, `import-namespace`, `require` and `defaults`. */
  name: SgNode | null;
  /** The import, require or import() node. For `defaults`, the `.defaults(...)` call. */
  node: SgNode;
  /** The statement at the top of the file that holds it. */
  statement: SgNode;
  /** Whether the binding is a single plain declaration at the top of the file, with no comment or type annotation. */
  simple: boolean;
  /** For `defaults`: the binding it derives from and the options object passed. */
  base?: RequestBinding;
  defaults?: SgNode | null;
}

/** An options object passed to request. */
export interface RequestOptions {
  node: SgNode;
  /** The properties by name, or null when the object has spreads, methods, shorthand or computed keys. */
  props: Map<string, SgNode> | null;
  /** Keys request does not document (none when `props` is null). */
  unknown: string[];
  get(name: string): SgNode | null;
}

/** What the code does with the value a call returns. */
export type CallUse = "await" | "then" | "stream" | "discarded" | "returned" | "value";

/** One call through a binding. */
export interface RequestCall {
  node: SgNode;
  binding: RequestBinding;
  /** The identifier the call goes through. */
  ref: SgNode;
  /** The member called: `get`, `post`, `defaults`, `jar`, ... Null for `request(...)` itself. */
  member: string | null;
  /** `request` sends a request; `defaults`, `jar`, `cookie` and `other` don't. */
  kind: "request" | "defaults" | "jar" | "cookie" | "other";
  /** The verb a shortcut sends (`GET` for `.get`), else the `method` option when it is a string literal, else `GET`; null when `method` is an expression. */
  method: string | null;
  /** The verb of the shortcut called, or null. */
  verb: string | null;
  args: SgNode[];
  /** The URL: the first argument when it isn't the options object, else `uri` or `url` of the options. */
  url: SgNode | null;
  /** The options: the object literal passed, or null (no options, or a variable). */
  options: RequestOptions | null;
  /** The options argument as passed (a variable, an object, ...). */
  optionsArg: SgNode | null;
  /** The last argument when it is a function. */
  callback: SgNode | null;
  /** The callback's `(error, response, body)` parameters, null where absent or not a plain name. */
  callbackParams: { error: SgNode | null; response: SgNode | null; body: SgNode | null } | null;
  use: CallUse;
  /** For `stream`: the stream members called on the returned request (`pipe`, `on`, ...). */
  streamMembers: string[];
}

const named = (node: SgNode | null | undefined): SgNode[] => node?.children().filter((c) => c.isNamed()) ?? [];
const hasComment = (node: SgNode): boolean => !!node.find({ rule: { kind: "comment" } });

/** The module a string node names, or null. */
export function moduleOf(node: SgNode | null | undefined): RequestModule | null {
  if (node?.kind() !== "string") return null;
  const value = node.text().slice(1, -1);
  return (MODULES as readonly string[]).includes(value) ? (value as RequestModule) : null;
}

function topLevel(node: SgNode): SgNode {
  let current = node;
  for (let parent = current.parent(); parent && parent.kind() !== "program"; parent = parent.parent()) current = parent;
  return current;
}

function singleDeclarator(statement: SgNode): SgNode | null {
  if (!["lexical_declaration", "variable_declaration"].includes(statement.kind())) return null;
  const decls = named(statement);
  return decls.length === 1 && decls[0]!.kind() === "variable_declarator" ? decls[0]! : null;
}

function isRequireOrImport(call: SgNode, fn: "require" | "import"): RequestModule | null {
  if (call.kind() !== "call_expression" || call.field("function")?.text() !== fn) return null;
  if (call.children().some((c) => ["optional_chain", "?.", "type_arguments"].includes(c.kind()))) return null;
  const args = named(call.field("arguments"));
  return args.length === 1 ? moduleOf(args[0]) : null;
}

/** Every place the file reaches one of the modules, in source order, plus `.defaults(...)` bindings derived from them. */
export function findBindings(root: SgNode): RequestBinding[] {
  const file = root.getRoot().root();
  const bindings: RequestBinding[] = [];
  for (const statement of file.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const module = moduleOf(statement.field("source"));
    if (!module) continue;
    const promise = module !== "request";
    const top = topLevel(statement);
    if (statement.kind() === "export_statement") {
      bindings.push({ module, form: "reexport", promise, name: null, node: statement, statement: top, simple: false });
      continue;
    }
    if (statement.children().some((c) => c.kind() === "type")) {
      bindings.push({ module, form: "import-type", promise, name: null, node: statement, statement: top, simple: false });
      continue;
    }
    const clause = named(statement).find((c) => c.kind() === "import_clause");
    const parts = named(clause);
    const only = parts.length === 1 ? parts[0]! : null;
    if (only?.kind() === "identifier") {
      bindings.push({ module, form: "import-default", promise, name: only, node: statement, statement: top, simple: named(statement).length === 2 && !hasComment(statement) });
    } else if (only?.kind() === "namespace_import") {
      bindings.push({ module, form: "import-namespace", promise, name: named(only).find((c) => c.kind() === "identifier") ?? null, node: statement, statement: top, simple: false });
    } else {
      bindings.push({ module, form: "import-named", promise, name: null, node: statement, statement: top, simple: false });
    }
  }
  for (const call of file.findAll({ rule: { kind: "call_expression" } })) {
    const required = isRequireOrImport(call, "require");
    const imported = required ? null : isRequireOrImport(call, "import");
    const module = required ?? imported;
    if (!module) continue;
    const promise = module !== "request";
    const top = topLevel(call);
    if (imported) {
      bindings.push({ module, form: "dynamic-import", promise, name: null, node: call, statement: top, simple: false });
      continue;
    }
    const declarator = call.parent();
    const name = declarator?.kind() === "variable_declarator" && declarator.field("value")?.equals(call) ? declarator.field("name") : null;
    if (name?.kind() === "identifier") {
      const statement = declarator!.parent()!;
      const simple = statement.parent()?.kind() === "program" && !!singleDeclarator(statement)?.equals(declarator!) && !declarator!.field("type") && !hasComment(statement);
      bindings.push({ module, form: "require", promise, name, node: call, statement: top, simple });
    } else {
      bindings.push({ module, form: "require-inline", promise, name: null, node: call, statement: top, simple: false });
    }
  }
  bindings.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
  for (const base of [...bindings]) {
    if (!base.name) continue;
    for (const ref of usesOf(base)) {
      const call = callAt(ref, base);
      if (call?.member !== "defaults") continue;
      const declarator = call.node.parent();
      const name = declarator?.kind() === "variable_declarator" && declarator.field("value")?.equals(call.node) ? declarator.field("name") : null;
      if (name?.kind() !== "identifier") continue;
      const statement = declarator!.parent()!;
      bindings.push({ module: base.module, form: "defaults", promise: base.promise, name, node: call.node, statement: topLevel(call.node), simple: statement.parent()?.kind() === "program" && !!singleDeclarator(statement), base, defaults: call.optionsArg });
    }
  }
  return bindings;
}

const REF_KINDS = new Set(["identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern", "type_identifier"]);

/**
 * Every other identifier in the file that has the binding's name: its uses, and any local that shadows it.
 * It matches by name, not by scope, so a shadowing parameter shows up as a use that isn't a call.
 */
export function usesOf(binding: RequestBinding): SgNode[] {
  if (!binding.name) return [];
  const name = binding.name;
  const file = name.getRoot().root();
  return file
    .findAll({ rule: { any: [...REF_KINDS].map((kind) => ({ kind })) } })
    .filter((node) => node.text() === name.text() && !node.equals(name));
}

/** An options object's properties, read as request reads them. */
export function optionsOf(node: SgNode | null | undefined, promise = false): RequestOptions | null {
  if (node?.kind() !== "object") return null;
  let props: Map<string, SgNode> | null = new Map();
  for (const child of named(node)) {
    if (child.kind() === "comment") continue;
    const key = child.kind() === "pair" ? child.field("key") : null;
    const value = child.kind() === "pair" ? child.field("value") : null;
    const name = key?.kind() === "property_identifier" ? key.text() : key?.kind() === "string" ? key.text().slice(1, -1) : null;
    if (!value || name === null || props.has(name)) {
      props = null;
      break;
    }
    props.set(name, value);
  }
  const known = new Set<string>([...OPTIONS, ...(promise ? PROMISE_OPTIONS : [])]);
  const unknown = props ? [...props.keys()].filter((k) => !known.has(k)) : [];
  return { node, props, unknown, get: (name) => props?.get(name) ?? null };
}

const STREAM_MEMBERS = new Set(["pipe", "on", "once", "abort", "form", "auth", "setHeader", "write", "end", "resume", "pause", "destroy", "oauth", "jar", "aws", "httpSignature", "hawk", "toJSON"]);
const PROMISE_MEMBERS = new Set(["then", "catch", "finally", "promise", "tap", "spread"]);

function useOf(call: SgNode): { use: CallUse; streamMembers: string[] } {
  const parent = call.parent();
  if (!parent) return { use: "value", streamMembers: [] };
  if (parent.kind() === "await_expression") return { use: "await", streamMembers: [] };
  if (parent.kind() === "expression_statement") return { use: "discarded", streamMembers: [] };
  if (parent.kind() === "return_statement" || (parent.kind() === "arrow_function" && parent.field("body")?.equals(call))) return { use: "returned", streamMembers: [] };
  if (parent.kind() === "member_expression" && parent.field("object")?.equals(call)) {
    const prop = parent.field("property")?.text() ?? "";
    if (PROMISE_MEMBERS.has(prop)) return { use: "then", streamMembers: [] };
    if (STREAM_MEMBERS.has(prop)) return { use: "stream", streamMembers: [prop] };
  }
  const declarator = parent.kind() === "variable_declarator" && parent.field("value")?.equals(call) ? parent : null;
  const name = declarator?.field("name");
  if (name?.kind() === "identifier") {
    const scope = name.ancestors().find((a) => ["statement_block", "program"].includes(a.kind()));
    const members = new Set<string>();
    for (const id of scope?.findAll({ rule: { kind: "identifier" } }) ?? []) {
      if (id.text() !== name.text() || id.equals(name)) continue;
      const m = id.parent();
      const prop = m?.kind() === "member_expression" && m.field("object")?.equals(id) ? m.field("property")?.text() : null;
      if (prop && STREAM_MEMBERS.has(prop)) members.add(prop);
    }
    if (members.size) return { use: "stream", streamMembers: [...members] };
  }
  return { use: "value", streamMembers: [] };
}

const FUNCTION_KINDS = new Set(["arrow_function", "function_expression", "function"]);

function paramName(param: SgNode | undefined): SgNode | null {
  if (!param) return null;
  if (param.kind() === "identifier") return param;
  if (param.kind() === "required_parameter" && !param.field("value")) {
    const pattern = param.field("pattern");
    return pattern?.kind() === "identifier" ? pattern : null;
  }
  return null;
}

/** The request call `ref` (a use of `binding`) makes: `ref(...)` or `ref.member(...)`. Null for any other use. */
export function callAt(ref: SgNode, binding: RequestBinding): RequestCall | null {
  const parent = ref.parent();
  let member: string | null = null;
  let call: SgNode | null | undefined = parent;
  if (parent?.kind() === "member_expression" && parent.field("object")?.equals(ref)) {
    if (parent.children().some((c) => c.kind() === "optional_chain")) return null;
    member = parent.field("property")?.text() ?? null;
    call = parent.parent();
    if (call?.kind() !== "call_expression" || !call.field("function")?.equals(parent)) return null;
  } else if (call?.kind() !== "call_expression" || !call.field("function")?.equals(ref)) {
    return null;
  }
  if (call.children().some((c) => ["optional_chain", "type_arguments"].includes(c.kind()))) return null;
  const verb = member ? VERBS[member] ?? null : null;
  const kind = member === null || verb ? "request" : member === "defaults" ? "defaults" : member === "jar" ? "jar" : member === "cookie" ? "cookie" : "other";
  const args = named(call.field("arguments"));
  const last = args.at(-1);
  const callback = kind === "request" && last && FUNCTION_KINDS.has(last.kind()) ? last : null;
  const rest = callback ? args.slice(0, -1) : args;
  let url: SgNode | null = null;
  let optionsArg: SgNode | null = null;
  if (kind === "request") {
    if (rest.length >= 2) [url, optionsArg] = [rest[0]!, rest[1]!];
    else if (rest.length === 1) {
      if (rest[0]!.kind() === "object" || rest[0]!.kind() === "identifier") optionsArg = rest[0]!;
      else url = rest[0]!;
    }
  } else if (kind === "defaults") optionsArg = rest[0] ?? null;
  const options = optionsOf(optionsArg, binding.promise);
  if (!url && options) url = options.get("uri") ?? options.get("url");
  const methodNode = options?.get("method") ?? null;
  const literalMethod = methodNode?.kind() === "string" ? methodNode.text().slice(1, -1).toUpperCase() : null;
  const method = kind !== "request" ? null : verb ?? (methodNode ? literalMethod : "GET");
  let callbackParams: RequestCall["callbackParams"] = null;
  if (callback) {
    const params = callback.field("parameters");
    const list = params ? named(params) : callback.field("parameter") ? [callback.field("parameter")!] : [];
    callbackParams = { error: paramName(list[0]), response: paramName(list[1]), body: paramName(list[2]) };
  }
  return { node: call, binding, ref, member, kind, method, verb, args, url, options, optionsArg, callback, callbackParams, ...useOf(call) };
}

/** Every call through the file's named bindings (`request(...)`, `request.get(...)`, `request.defaults(...)`, ...), in source order. */
export function findCalls(root: SgNode, bindings: RequestBinding[] = findBindings(root)): RequestCall[] {
  const calls: RequestCall[] = [];
  for (const binding of bindings) {
    for (const ref of usesOf(binding)) {
      if (!root.contains(ref)) continue;
      const call = callAt(ref, binding);
      if (call) calls.push(call);
    }
  }
  return calls.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** An edit that deletes a binding's statement, leaving its line empty. */
export function removeBinding(binding: RequestBinding): Edit {
  return binding.statement.replace("");
}

import type { Edit, SgNode } from "codemod/ast-grep";

/** How a fetch call is reached: the bare global, or a member of a global object. */
export type FetchCallee = "fetch" | "globalThis.fetch" | "window.fetch" | "self.fetch";

/** One `fetch(input, init)` call and the parts of it that are literal enough to read. */
export interface FetchCall {
  /** The `call_expression`. */
  node: SgNode;
  callee: FetchCallee;
  /** The first argument: a URL string, a `URL`, a `Request` or any expression. Null without arguments. */
  url: SgNode | null;
  /** The second argument when there is one. */
  init: SgNode | null;
  /** The init's properties by name when it is an object literal of plain `key: value` pairs; null otherwise (a variable, a spread, computed keys). */
  options: Map<string, SgNode> | null;
  /** The method, upper-cased, when it is a string literal or absent (`"GET"`); null when it is an expression. */
  method: string | null;
  /** The headers as `[name, value]` when they are an object literal of plain pairs, names as written; null otherwise, `[]` when absent. */
  headers: Array<[string, SgNode]> | null;
  /** The init's `body`. */
  body: SgNode | null;
  /** `x` when the body is `JSON.stringify(x)`. */
  json: SgNode | null;
  /** The init's `signal`. */
  signal: SgNode | null;
  /** `ms` when the signal is `AbortSignal.timeout(ms)`. */
  timeout: SgNode | null;
  /** The `await` that takes the call's promise, when the call is awaited directly. */
  awaited: SgNode | null;
  /** The name the awaited response is bound to (`const res = await fetch(...)`). */
  response: SgNode | null;
}

/** One read of a response bound to a name. */
export interface ResponseRead {
  node: SgNode;
  /** A body read (`json`, `text`, `arrayBuffer`, `blob`, `formData`, `body`), a field (`ok`, `status`, `statusText`, `headers`, `url`, `redirected`, `type`), `headers.get` and the like, or `other` (the response passed on, `clone()`, ...). */
  member: string;
  /** Whether a body read's promise is awaited directly. */
  awaited: boolean;
}

/** The parts a fetch call is built from. Every value is expression text, written as it is given. */
export interface FetchParts {
  /** The URL expression. */
  url: string;
  /** Query parameters to append: `[name, value]` pairs, or the text of an object or `URLSearchParams` expression. */
  query?: Array<[string, string]> | string;
  /** The method, e.g. `"POST"`. Omitted when absent. */
  method?: string;
  /** Header pairs in order. A name is printed as a JSON string; a value is expression text. Or the text of a headers expression. */
  headers?: Array<[string, string]> | string;
  /** The body expression, sent as it is. */
  body?: string;
  /** A value sent as JSON: the body becomes `JSON.stringify(value)` and `content-type: application/json` is added unless the headers have a content type. */
  json?: string;
  /** Milliseconds, as expression text: the signal becomes `AbortSignal.timeout(ms)`. */
  timeout?: string;
  /** A signal expression; ignored when `timeout` is given. */
  signal?: string;
  /** `"follow"`, `"manual"` or `"error"`. */
  redirect?: "follow" | "manual" | "error";
  /** More init properties, `[key, value text]`, after the ones above. */
  extra?: Array<[string, string]>;
  /** Write `globalThis.fetch`, `globalThis.JSON`, `globalThis.URLSearchParams` and `globalThis.AbortSignal`, safe from local names that shadow them. */
  global?: boolean;
}

const named = (node: SgNode | null | undefined): SgNode[] => node?.children().filter((c) => c.isNamed()) ?? [];

/** A string literal's value, or null for any other node (template strings with substitutions included). */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return node.text().slice(1, -1);
  if (node.kind() === "template_string" && !named(node).some((c) => c.kind() === "template_substitution")) return node.text().slice(1, -1);
  return null;
}

/** An object literal's plain `key: value` pairs by key (identifier or string keys); null when it has spreads, methods, shorthand or computed keys, or repeats a key. */
export function objectProperties(node: SgNode | null | undefined): Map<string, SgNode> | null {
  if (node?.kind() !== "object") return null;
  const props = new Map<string, SgNode>();
  for (const child of named(node)) {
    if (child.kind() === "comment") continue;
    if (child.kind() !== "pair") return null;
    const key = child.field("key");
    const value = child.field("value");
    if (!key || !value) return null;
    const name = key.kind() === "property_identifier" ? key.text() : key.kind() === "string" ? key.text().slice(1, -1) : null;
    if (name === null || props.has(name)) return null;
    props.set(name, value);
  }
  return props;
}

const DECLARING = new Set(["variable_declarator", "function_declaration", "class_declaration", "import_specifier", "import_clause", "namespace_import", "required_parameter", "optional_parameter", "formal_parameters", "shorthand_property_identifier_pattern", "pair_pattern", "array_pattern", "rest_pattern", "assignment_pattern"]);

/** Whether the file declares its own `name` anywhere (import, variable, parameter, function or class), which may shadow the global. */
export function declaresName(root: SgNode, name: string): boolean {
  for (const id of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier_pattern" }] } })) {
    if (id.text() !== name) continue;
    if (id.kind() === "shorthand_property_identifier_pattern") return true;
    const parent = id.parent();
    if (!parent) continue;
    const kind = parent.kind();
    if (kind === "variable_declarator" || kind === "function_declaration" || kind === "class_declaration") {
      if (parent.field("name")?.equals(id)) return true;
      continue;
    }
    if (kind === "pair_pattern") {
      if (parent.field("value")?.equals(id)) return true;
      continue;
    }
    if (kind === "arrow_function" && parent.field("parameter")?.equals(id)) return true;
    if (DECLARING.has(kind)) return true;
  }
  return false;
}

function calleeOf(call: SgNode): FetchCallee | null {
  const fn = call.field("function");
  if (!fn) return null;
  if (fn.kind() === "identifier") return fn.text() === "fetch" ? "fetch" : null;
  if (fn.kind() !== "member_expression") return null;
  const object = fn.field("object");
  if (fn.field("property")?.text() !== "fetch" || object?.kind() !== "identifier") return null;
  const owner = object.text();
  return owner === "globalThis" || owner === "window" || owner === "self" ? (`${owner}.fetch` as FetchCallee) : null;
}

function readCall(call: SgNode, callee: FetchCallee): FetchCall {
  const args = named(call.field("arguments"));
  const url = args[0] ?? null;
  const init = args[1] ?? null;
  const options = init ? objectProperties(init) : new Map<string, SgNode>();
  const methodNode = options?.get("method") ?? null;
  const method = !options ? null : !methodNode ? "GET" : stringValue(methodNode)?.toUpperCase() ?? null;
  const headersNode = options?.get("headers") ?? null;
  const headerProps = headersNode ? objectProperties(headersNode) : new Map<string, SgNode>();
  const headers = !options || !headerProps ? null : [...headerProps];
  const body = options?.get("body") ?? null;
  let json: SgNode | null = null;
  if (body?.kind() === "call_expression" && /^(globalThis\.)?JSON\.stringify$/.test(body.field("function")?.text() ?? "")) {
    const values = named(body.field("arguments"));
    if (values.length === 1) json = values[0]!;
  }
  const signal = options?.get("signal") ?? null;
  let timeout: SgNode | null = null;
  if (signal?.kind() === "call_expression" && /^(globalThis\.)?AbortSignal\.timeout$/.test(signal.field("function")?.text() ?? "")) {
    timeout = named(signal.field("arguments"))[0] ?? null;
  }
  const parent = call.parent();
  const awaited = parent?.kind() === "await_expression" ? parent : null;
  const declarator = awaited?.parent();
  const response = declarator?.kind() === "variable_declarator" && declarator.field("name")?.kind() === "identifier" ? declarator.field("name") : null;
  return { node: call, callee, url, init, options, method, headers, body, json, signal, timeout, awaited, response };
}

/**
 * The calls to the global `fetch` under `root`: `fetch(...)`, `globalThis.fetch(...)`, `window.fetch(...)` and
 * `self.fetch(...)`. Bare `fetch(...)` calls are left out when the file declares its own `fetch`.
 */
export function findFetchCalls(root: SgNode): FetchCall[] {
  const file = root.getRoot().root();
  const shadowed = declaresName(file, "fetch");
  const calls: FetchCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = calleeOf(call);
    if (!callee || (callee === "fetch" && shadowed)) continue;
    calls.push(readCall(call, callee));
  }
  return calls;
}

/** The fetch call at `node`, or null when `node` is not a call to the global `fetch`. */
export function fetchCallAt(node: SgNode): FetchCall | null {
  if (node.kind() !== "call_expression") return null;
  const callee = calleeOf(node);
  if (!callee) return null;
  if (callee === "fetch" && declaresName(node.getRoot().root(), "fetch")) return null;
  return readCall(node, callee);
}

const BODY_READS = new Set(["json", "text", "arrayBuffer", "blob", "formData", "bytes"]);

/** What the code does with a response bound to `name` (an identifier node that declares it), within the declaration's scope. */
export function responseReads(name: SgNode): ResponseRead[] {
  const scope = name.ancestors().find((a) => ["statement_block", "program"].includes(a.kind())) ?? name.getRoot().root();
  const reads: ResponseRead[] = [];
  for (const id of scope.findAll({ rule: { kind: "identifier", regex: `^${name.text().replace(/[$]/g, "\\$")}$` } })) {
    if (id.equals(name)) continue;
    const parent = id.parent();
    if (parent?.kind() !== "member_expression" || !parent.field("object")?.equals(id)) {
      reads.push({ node: id, member: "other", awaited: false });
      continue;
    }
    const prop = parent.field("property")?.text() ?? "";
    const call = parent.parent();
    if (prop === "headers" && call?.kind() === "member_expression") {
      reads.push({ node: call, member: `headers.${call.field("property")?.text()}`, awaited: false });
      continue;
    }
    if (BODY_READS.has(prop) && call?.kind() === "call_expression") {
      reads.push({ node: call, member: prop, awaited: call.parent()?.kind() === "await_expression" });
      continue;
    }
    reads.push({ node: parent, member: prop, awaited: false });
  }
  return reads;
}

const qualify = (global: boolean | undefined, name: string): string => (global ? `globalThis.${name}` : name);

/** `[key, value]` pairs as an object literal: `{ "a": x, "b": y }`, keys printed as JSON strings. */
export function objectText(pairs: Array<[string, string]>): string {
  return pairs.length ? `{ ${pairs.map(([key, value]) => `${JSON.stringify(key)}: ${value}`).join(", ")} }` : "{}";
}

/** `url` with `query` appended: a template string that keeps `url`'s own query (`?` or `&`), with `URLSearchParams` printing the values. */
export function withQueryText(url: string, query: Array<[string, string]> | string, global?: boolean): string {
  const params = `new ${qualify(global, "URLSearchParams")}(${typeof query === "string" ? query : objectText(query)})`;
  const literal = /^(["'])(.*)\1$/s.exec(url);
  if (literal && !/[`$\\]/.test(literal[2]!)) return `\`${literal[2]}${literal[2]!.includes("?") ? "&" : "?"}\${${params}}\``;
  return `\`\${${url}}\${String(${url}).includes("?") ? "&" : "?"}\${${params}}\``;
}

/** The global fetch as a callee: `fetch`, or `globalThis.fetch` with `global`, for a call whose arguments stay as they are. */
export function fetchCalleeText(global?: boolean): string {
  return qualify(global, "fetch");
}

/** An edit that makes `callee` (the function of a call) the global fetch, keeping the call's arguments. */
export function replaceCalleeWithFetch(callee: SgNode, global?: boolean): Edit {
  return callee.replace(fetchCalleeText(global));
}

/** `JSON.stringify(value)`. */
export function jsonBodyText(value: string, global?: boolean): string {
  return `${qualify(global, "JSON")}.stringify(${value})`;
}

/** `AbortSignal.timeout(ms)`. */
export function timeoutSignalText(ms: string, global?: boolean): string {
  return `${qualify(global, "AbortSignal")}.timeout(${ms})`;
}

/** The init object of a fetch call built from `parts`, or null when it would be empty. */
export function fetchInitText(parts: Omit<FetchParts, "url">): string | null {
  const init: Array<[string, string]> = [];
  if (parts.method !== undefined) init.push(["method", JSON.stringify(parts.method)]);
  let headers = parts.headers;
  if (parts.json !== undefined && Array.isArray(headers ?? [])) {
    const list = [...((headers as Array<[string, string]>) ?? [])];
    if (!list.some(([name]) => name.toLowerCase() === "content-type")) list.push(["content-type", '"application/json"']);
    headers = list;
  }
  if (typeof headers === "string") init.push(["headers", headers]);
  else if (headers?.length) init.push(["headers", objectText(headers)]);
  if (parts.json !== undefined) init.push(["body", jsonBodyText(parts.json, parts.global)]);
  else if (parts.body !== undefined) init.push(["body", parts.body]);
  if (parts.timeout !== undefined) init.push(["signal", timeoutSignalText(parts.timeout, parts.global)]);
  else if (parts.signal !== undefined) init.push(["signal", parts.signal]);
  if (parts.redirect !== undefined) init.push(["redirect", JSON.stringify(parts.redirect)]);
  init.push(...(parts.extra ?? []));
  return init.length ? `{ ${init.map(([key, value]) => `${key}: ${value}`).join(", ")} }` : null;
}

/**
 * A fetch call built from `parts`: `fetch(url, { method, headers, body, signal, redirect, ...extra })`, keeping that
 * order. `json` writes the body with `JSON.stringify` and adds a JSON content type unless one is set; `query`
 * appends `URLSearchParams`; `timeout` writes `AbortSignal.timeout(ms)`.
 */
export function fetchCallText(parts: FetchParts): string {
  const url = parts.query !== undefined ? withQueryText(parts.url, parts.query, parts.global) : parts.url;
  const init = fetchInitText(parts);
  return `${qualify(parts.global, "fetch")}(${url}${init ? `, ${init}` : ""})`;
}

/** An edit that replaces `node` with the fetch call built from `parts`. */
export function replaceWithFetch(node: SgNode, parts: FetchParts): Edit {
  return node.replace(fetchCallText(parts));
}

/** `await res.json()` (or `res.json()` with `{ await: false }`); also for `text`, `arrayBuffer`, `blob` and `formData`. */
export function responseBodyText(response: string, read: "json" | "text" | "arrayBuffer" | "blob" | "formData" = "json", options: { await?: boolean } = {}): string {
  return `${options.await === false ? "" : "await "}${response}.${read}()`;
}

/** `res.ok`. */
export function responseOkText(response: string): string {
  return `${response}.ok`;
}

/** `if (!res.ok) throw new Error(\`HTTP ${res.status}\`);`, with the error expression replaceable. */
export function throwUnlessOkText(response: string, error?: string, global?: boolean): string {
  return `if (!${response}.ok) throw ${error ?? `new ${qualify(global, "Error")}(\`HTTP \${${response}.status}\`)`};`;
}

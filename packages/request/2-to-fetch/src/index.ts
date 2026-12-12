/**
 * @codemod-models/request-2-to-fetch: helpers that move request and request-promise calls to the global `fetch`.
 * They read with `@codemod-models/request-2` and write the fetch call with `@codemod-models/web-platform-1`.
 * The rules, messages and output are those of Dot's standalone request-to-native-fetch codemod (batch 5), whose
 * fixtures are this package's specs.
 */
import type { Edit, SgNode } from "codemod/ast-grep";
import { insertBefore } from "codemod/ast-edit";
import { callAt as requestCallAt, findBindings, optionsOf, usesOf, type RequestBinding, type RequestCall } from "@codemod-models/request-2";
import { fetchCallText, responseBodyText, responseOkText } from "@codemod-models/web-platform-1";

export { admitsOldNode, oldNodeTarget, type Evidence } from "@codemod-models/js-modules-1";

/** The comment left above a binding or statement this migration could not move. A file that has it keeps it, once. */
export const TODO = "TODO(request-to-fetch): Review callback, stream, option, and error semantics.";

/** The comment left above each request binding of a file whose target permits a Node below 18. */
export function oldNodeTodo(source: string): string {
  const clean = source.replace(/\*\//g, "* /").replace(/[\r\n\u2028\u2029]/g, " ");
  return `TODO(request-to-fetch): Skipped; ${clean} permits Node below 18. Upgrade the target before using native fetch.`;
}

type Node = SgNode;
type UtilModule = "util" | "node:util";
/** A plain top-level binding: a request one from the model, or one of `node:util` for `util.promisify(request)`. */
interface Binding {
  name: Node;
  statement: Node;
  request: RequestBinding | null;
  util: boolean;
}

export interface MigrateOptions {
  /** Evidence that the target runs a Node below 18 (see `oldNodeTarget`): every request binding gets the TODO instead. */
  oldNode?: { source: string } | null;
  /** Whether callbacks may move (JavaScript files without `// @ts-check`). Default: from the file's extension. */
  callbacks?: boolean;
}

export interface MigrateResult {
  changes: Edit[];
  /** Calls moved to fetch. */
  migrated: number;
  /** Statements that got a TODO. */
  flagged: number;
}

const named = (node: Node | null | undefined): Node[] => node?.children().filter((c) => c.isNamed()) ?? [];
type OfKind<K extends string> = Node & { kind(): K };
const is = <K extends string>(node: Node | null | undefined, kind: K): node is OfKind<K> => node?.kind() === kind;
const same = (a: Node | null | undefined, b: Node | null | undefined): boolean => !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
const hasComment = (node: Node): boolean => is(node, "comment") || !!node.find({ rule: { kind: "comment" } });
const overlaps = (a: Node, b: Node): boolean => a.range().start.index < b.range().end.index && b.range().start.index < a.range().end.index;
const contains = (a: Node, b: Node): boolean => a.range().start.index <= b.range().start.index && b.range().end.index <= a.range().end.index;
const plainCall = (node: Node): boolean => !node.children().some((c) => ["optional_chain", "?.", "type_arguments"].includes(c.kind()));

function walk(node: Node): Node[] {
  const all: Node[] = [];
  const pending = [node];
  while (pending.length) {
    const next = pending.pop()!;
    all.push(next);
    for (const child of next.children()) pending.push(child);
  }
  return all;
}

function declarator(statement: Node): Node | null {
  if (!["lexical_declaration", "variable_declaration"].includes(statement.kind())) return null;
  const decls = named(statement);
  return decls.length === 1 && is(decls[0], "variable_declarator") ? decls[0]! : null;
}

function utilModule(node: Node | null | undefined): UtilModule | null {
  const match = is(node, "string") ? /^(['"])((?:node:)?util)\1$/.exec(node.text()) : null;
  return match ? (match[2] as UtilModule) : null;
}

/** A top-level `import util from "util"` or `const util = require("node:util")`. */
function utilBinding(statement: Node, noShadowRequire: boolean): Binding | null {
  if (hasComment(statement)) return null;
  if (is(statement, "import_statement")) {
    if (statement.children().some((c) => c.kind() === "type") || !utilModule(statement.field("source"))) return null;
    const parts = named(statement);
    const imports = named(parts.find((p) => is(p, "import_clause")));
    return parts.length === 2 && imports.length === 1 && is(imports[0], "identifier") ? { name: imports[0]!, statement, request: null, util: true } : null;
  }
  const decl = declarator(statement);
  const name = decl?.field("name");
  const value = decl?.field("value");
  if (!noShadowRequire || !is(name, "identifier") || decl?.field("type") || !is(value, "call_expression") || value.field("function")?.text() !== "require" || !plainCall(value)) return null;
  const args = named(value.field("arguments"));
  return args.length === 1 && utilModule(args[0]) ? { name, statement, request: null, util: true } : null;
}

function statementIndent(node: Node, file: Node): string {
  let current = node;
  while (current.parent() && !/(?:statement|declaration)$/.test(current.kind())) current = current.parent()!;
  const { start } = current.range();
  const prefix = file.text().split("\n")[start.line]?.slice(0, start.column) ?? "";
  return /^[ \t]*$/.test(prefix) ? prefix : "";
}

/** Options as request reads them, with the keys this migration accepts: plain names, no repeats. */
function plainOptions(node: Node | null | undefined): Map<string, Node> | null {
  const props = optionsOf(node)?.props ?? null;
  if (!props || named(node).some((c) => !is(c, "pair"))) return null;
  for (const key of props.keys()) if (!/^[A-Za-z0-9-]+$/.test(key)) return null;
  return props;
}

function absoluteHttp(node: Node | null | undefined): node is Node {
  return is(node, "string") && /^(['"])https?:\/\/(?:[A-Za-z0-9-]+\.)*[A-Za-z0-9-]+(?::[0-9]{1,5})?(?:[/?][^'"\\\s#]*)?\1$/.test(node.text());
}

/** The headers of a JSON call, lower-cased, with `accept` and (for POST) `content-type` added; null for any header that changes transport, auth or framing. */
function jsonHeaders(headers: Node | null, post: boolean): Array<[string, string]> | null {
  const entries = headers ? plainOptions(headers) : new Map<string, Node>();
  if (!entries) return null;
  const values = new Map<string, string>();
  for (const [key, value] of entries) {
    const lower = key.toLowerCase();
    if (!["accept", "content-type", "user-agent"].includes(lower) && !lower.startsWith("x-")) return null;
    if (!is(value, "string") || /[\\\r\n]/.test(value.text()) || values.has(lower)) return null;
    if (lower === "content-type" && (!post || !/^(['"])application\/json\1$/i.test(value.text()))) return null;
    values.set(lower, value.text());
  }
  if (!values.has("accept")) values.set("accept", '"application/json"');
  if (post && !values.has("content-type")) values.set("content-type", '"application/json"');
  return [...values];
}

function staticLiteral(node: Node): boolean {
  if (["string", "number", "true", "false", "null"].includes(node.kind())) return true;
  if (is(node, "object")) {
    const entries = plainOptions(node);
    return entries !== null && [...entries.values()].every(staticLiteral);
  }
  return is(node, "array") && named(node).every(staticLiteral);
}

/** A call this migration may move: `request(...)`, `request.get(...)` or `request.post(...)` on a binding. */
function movableCall(ref: Node, binding: RequestBinding): RequestCall | null {
  const call = requestCallAt(ref, binding);
  return call && call.kind === "request" && (call.member === null || call.member === "get" || call.member === "post") ? call : null;
}

/**
 * The fetch expression for a JSON call: `globalThis.fetch(url, { method, headers, body, redirect })` and a
 * `.then` that reads the body as request's `json: true` does (parsed JSON, the text when it isn't JSON,
 * `undefined` when empty). `rejectStatus` rejects non-2xx with an Error carrying `statusCode` and `error`, as
 * request-promise does. `omitCallback` leaves the last argument out (a callback the caller wraps). Null when the call isn't a literal absolute http(s) URL, GET or POST, `json: true`,
 * a plain object or array POST body, and a few literal headers.
 */
export function fetchFor(call: RequestCall, rejectStatus: boolean, indent: string, liftedOptions?: Node, omitCallback = false): string | null {
  if (hasComment(call.node)) return null;
  const args = omitCallback ? call.args.slice(0, -1) : call.args;
  if (args.length < 1 || args.length > 2) return null;
  const urlArg = args.length === 2 ? args[0] : undefined;
  const props = plainOptions(liftedOptions ?? args[args.length - 1]);
  if (!props || props.get("json")?.text() !== "true" || [...props.keys()].some((key) => !["uri", "url", "method", "json", "body", "headers"].includes(key))) return null;
  const uri = props.get("uri");
  const urlProp = props.get("url");
  if ([uri, urlProp, urlArg].filter(Boolean).length !== 1) return null;
  const url = uri ?? urlProp ?? urlArg;
  if (!absoluteHttp(url)) return null;
  const method = props.get("method");
  if (method && (!is(method, "string") || !/^(['"])(GET|POST)\1$/.test(method.text()))) return null;
  if (method && call.verb && method.text().slice(1, -1) !== call.verb) return null;
  const verb = call.verb ?? method?.text().slice(1, -1) ?? "GET";
  const post = verb === "POST";
  const body = props.get("body");
  if (post ? !is(body, "object") && !is(body, "array") : !!body) return null;
  const headers = jsonHeaders(props.get("headers") ?? null, post);
  if (!headers) return null;
  const request = fetchCallText({ url: url.text(), method: verb, headers, json: body?.text(), redirect: post ? "manual" : undefined, global: true });
  return `${request}.then(async response => {
    const text = ${responseBodyText("response", "text")};
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }${rejectStatus ? `
    if (!${responseOkText("response")}) {
      throw globalThis.Object.assign(new globalThis.Error(\`HTTP \${response.status}\`), {
        statusCode: response.status,
        error: data,
      });
    }` : ""}
    return data;
  })`.replace(/\n/g, "\n" + indent);
}

/** The callback of a discarded `request(..., (err, _res, body) => ...)` that ignores the response and only tests the error. */
function callbackOf(call: RequestCall): Node | null {
  if (call.use !== "discarded") return null;
  const callback = call.args.at(-1);
  if (!is(callback, "arrow_function") || callback.children().some((c) => c.kind() === "async")) return null;
  const parameters = named(callback.field("parameters")).map((part) => {
    if (is(part, "identifier")) return part;
    if (is(part, "required_parameter") && !part.field("type") && !part.field("value")) return part.field("pattern");
    return null;
  });
  if (parameters.length !== 3 || !parameters.every((p) => is(p, "identifier"))) return null;
  const [error, response] = parameters as [Node, Node, Node];
  const body = callback.field("body");
  if (!body) return null;
  const probes = walk(body).some(
    (part) =>
      (["identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"].includes(part.kind()) && part.text() === response.text()) ||
      (["member_expression", "subscript_expression"].includes(part.kind()) && part.field("object")?.text() === error.text()),
  );
  return probes ? null : callback;
}

function topLevel(node: Node, file: Node): Node {
  let current = node;
  while (current.parent() && !same(current.parent(), file)) current = current.parent()!;
  return current;
}

/** An edit that puts `/* message *\/` on its own line above a top-level statement, unless the comment is already there. */
export function flag(file: Node, statement: Node, message = TODO): Edit | null {
  const prev = named(file).filter((n) => n.range().end.index <= statement.range().start.index).pop();
  if (is(prev, "comment") && prev.text().includes(message)) return null;
  return insertBefore(statement, `/* ${message} */`);
}

/**
 * Moves the request calls of one file to fetch, or flags what it can't move. `root` is the file's root; a
 * binding is removed only when every one of its uses moved.
 */
export function migrateFile(root: Node, options: MigrateOptions = {}): MigrateResult {
  const file = root.getRoot().root();
  const filename = root.getRoot().filename();
  const all = walk(file);
  const statements = named(file);
  const modelBindings = findBindings(file).filter((b) => b.form !== "defaults");
  if (!modelBindings.length) return { changes: [], migrated: 0, flagged: 0 };

  if (options.oldNode) {
    const message = oldNodeTodo(options.oldNode.source);
    const affected = new Map<number, Node>();
    for (const b of modelBindings) {
      const statement = topLevel(b.node, file);
      affected.set(statement.range().start.index, statement);
    }
    const changes = [...affected.values()].map((s) => flag(file, s, message)).filter((e): e is Edit => !!e);
    return { changes, migrated: 0, flagged: changes.length };
  }

  const callbacksAllowed = options.callbacks ?? (/\.(?:cjs|mjs|js|jsx)$/.test(filename) && !all.some((n) => is(n, "comment") && n.text().includes("@ts-check")));
  const refs = all.filter((n) => ["identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"].includes(n.kind()));
  const noShadowRequire = !refs.some((n) => n.text() === "require" && !same(n.parent()?.field("function"), n));
  const globallySafe =
    !all.some((n) => ["ERROR", "with_statement"].includes(n.kind())) &&
    !refs.some((n) => n.text() === "eval" || /\\[ux]/.test(n.text()) || (n.text() === "globalThis" && (!is(n.parent(), "member_expression") || !same(n.parent()?.field("object"), n))));

  const bindings: Binding[] = [];
  for (const statement of statements) {
    const util = utilBinding(statement, noShadowRequire);
    if (util) {
      bindings.push(util);
      continue;
    }
    const b = modelBindings.find((m) => same(m.statement, statement) && m.simple && m.name && (m.form === "import-default" || (m.form === "require" && noShadowRequire)));
    if (b) bindings.push({ name: b.name!, statement, request: b, util: false });
  }
  const isBinding = (statement: Node): boolean => bindings.some((b) => same(b.statement, statement));
  const usages = (name: Node): Node[] => refs.filter((ref) => ref.text() === name.text() && !same(ref, name));
  const requestCallOf = (node: Node): boolean => {
    if (!is(node, "call_expression")) return false;
    const fn = node.field("function");
    const ref = is(fn, "member_expression") ? fn.field("object") : fn;
    if (!is(ref, "identifier")) return false;
    return bindings.some((b) => b.request && b.name.text() === ref.text() && !!movableCall(ref, b.request));
  };
  const legacyNodes = modelBindings.map((b) => b.node);
  const related = (part: Node): boolean => legacyNodes.some((n) => same(n, part)) || requestCallOf(part);

  const flagged = new Map<number, Node>();
  const addFlag = (statement: Node) => flagged.set(statement.range().start.index, statement);
  const edits: Edit[] = [];
  const replacements: Array<{ node: Node; insert: string }> = [];

  for (const item of bindings) {
    const binding = item.request;
    if (!binding) continue;
    const uses = usesOf(binding);
    const selected: Array<{ node: Node; insert: string; literal?: Node }> = [];
    let good = globallySafe && uses.length > 0;
    let adapter: { statement: Node; name: Node; util: Binding } | undefined;
    if (good && binding.module === "request" && uses.length === 1) {
      const use = uses[0]!;
      const args = use.parent();
      const call = args?.parent();
      const fn = call?.field("function");
      const member = fn?.field("object");
      const util = bindings.find((b) => b.util && is(member, "identifier") && member.text() === b.name.text());
      const decl = call?.parent();
      const statement = decl?.parent();
      const name = decl?.field("name");
      if (
        is(args, "arguments") && named(args).length === 1 && is(call, "call_expression") && is(fn, "member_expression") &&
        fn.field("property")?.text() === "promisify" && plainCall(call) && plainCall(fn) && util && member &&
        usages(util.name).every((ref) => {
          const parent = ref.parent();
          return is(parent, "member_expression") && same(parent.field("object"), ref) && parent.field("property")?.text() === "promisify";
        }) &&
        statement && same(statement.parent(), file) && same(declarator(statement), decl) && same(decl?.field("value"), call) &&
        !decl?.field("type") && is(name, "identifier") && !hasComment(statement)
      ) {
        adapter = { statement, name, util };
      }
    }
    const activeUses = adapter ? usages(adapter.name) : uses;
    const callOf = (ref: Node): RequestCall | null => (adapter ? movableCall(ref, { ...binding, promise: true }) : movableCall(ref, binding));
    if (!activeUses.length) good = false;
    if (good && !activeUses.every((ref) => callOf(ref) !== null)) good = false;
    if (good) {
      for (const ref of activeUses) {
        const call = callOf(ref)!;
        const awaited = call.node.parent();
        let node: Node = call.node;
        const direct = binding.module === "request" && !adapter;
        const callback = direct && callbacksAllowed ? callbackOf(call) : null;
        if (direct ? !callback : !is(awaited, "await_expression")) continue;
        if (adapter) {
          const parens = awaited?.parent();
          const body = parens?.parent();
          if (!is(parens, "parenthesized_expression") || !is(body, "member_expression") || body.field("property")?.text() !== "body" || !same(body.field("object"), parens) || !plainCall(body)) continue;
          node = body;
        } else if (call.node.ancestors().some((a) => is(a, "try_statement"))) continue;
        let nested = false;
        for (let enclosing = call.node.parent(); enclosing; enclosing = enclosing.parent()) {
          if (related(enclosing)) {
            nested = true;
            break;
          }
        }
        if (nested || walk(call.node).slice(1).some(related)) continue;
        const argsForOptions = direct ? call.args.slice(0, -1) : [...call.args];
        const optsArg = argsForOptions.pop();
        const literal = is(optsArg, "identifier")
          ? statements.find((statement) => {
              const decl = declarator(statement);
              const name = decl?.field("name");
              const value = decl?.field("value");
              return (
                is(statement, "lexical_declaration") && statement.children().some((p) => p.kind() === "const") &&
                statement.range().end.index < call.node.range().start.index &&
                statements.slice(0, statements.indexOf(statement)).every(
                  (part) =>
                    is(part, "import_statement") || is(part, "comment") || is(part, "hash_bang_line") || is(part, "function_declaration") || isBinding(part) ||
                    (is(part, "expression_statement") && is(named(part)[0], "string")) ||
                    (is(part, "lexical_declaration") && part.children().some((t) => t.kind() === "const") && !!declarator(part)?.field("value") && staticLiteral(declarator(part)!.field("value")!)),
                ) &&
                !hasComment(statement) && is(name, "identifier") && name.text() === optsArg.text() && !decl?.field("type") &&
                is(value, "object") && staticLiteral(value) && usages(name).length === 1 && same(usages(name)[0], optsArg)
              );
            })
          : undefined;
        const indent = statementIndent(call.node, file);
        const output = fetchFor(call, binding.module !== "request", indent, literal ? declarator(literal)?.field("value") ?? undefined : undefined, direct);
        if (output && (!adapter || !call.verb)) {
          const insert = callback
            ? [
                "void ((pending, callback) => {",
                "  void pending.then(",
                "    body => { callback(null, void 0, body); },",
                "    error => { callback(error, void 0, void 0); },",
                "  ).catch(error => globalThis.queueMicrotask(() => { throw error; }));",
                `})(${output}, ${callback.text()})`,
              ].join("\n" + indent)
            : adapter
              ? `(await ${output})`
              : output;
          selected.push({ node, insert, literal });
        }
      }
    }
    if (selected.some((entry, i) => selected.some((other, j) => i !== j && overlaps(entry.node, other.node)))) selected.length = 0;
    if (!good || selected.length !== activeUses.length) addFlag(item.statement);
    if (!good || (adapter && selected.length !== activeUses.length)) continue;
    replacements.push(...selected);
    for (const entry of selected) if (entry.literal) edits.push(entry.literal.replace(""));
    if (selected.length === activeUses.length) {
      edits.push(item.statement.replace(""));
      if (adapter) {
        edits.push(adapter.statement.replace(""));
        if (usages(adapter.util.name).length === 1) edits.push(adapter.util.statement.replace(""));
      }
    }
  }
  for (const node of legacyNodes) {
    const statement = topLevel(node, file);
    if (!isBinding(statement) && !replacements.some((entry) => contains(entry.node, node))) addFlag(statement);
  }
  for (const entry of replacements) edits.push(entry.node.replace(entry.insert));
  let count = 0;
  for (const statement of flagged.values()) {
    const edit = flag(file, statement);
    if (edit) {
      edits.push(edit);
      count++;
    }
  }
  return { changes: edits, migrated: replacements.length, flagged: count };
}

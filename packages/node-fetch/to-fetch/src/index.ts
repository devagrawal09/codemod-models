/**
 * @codemod-models/node-fetch-to-fetch: helpers that move node-fetch 2 and 3 calls to the global `fetch`. They read
 * with `@codemod-models/node-fetch-2` or `-3` (by the app's declared major) and write with
 * `@codemod-models/web-platform-1`. The rules, messages and output are those of Dot's standalone
 * node-fetch-to-native-fetch codemod (batch 5), whose fixtures are this package's specs.
 */
import type { Edit, SgNode } from "codemod/ast-grep";
import { insertBefore } from "codemod/ast-edit";
import * as nodeFetch2 from "@codemod-models/node-fetch-2";
import * as nodeFetch3 from "@codemod-models/node-fetch-3";
import { replaceCalleeWithFetch } from "@codemod-models/web-platform-1";
import { oldNodeTarget, type Evidence } from "@codemod-models/request-2-to-fetch";

export { oldNodeTarget, type Evidence };

type Node = SgNode;
type OfKind<K extends string> = Node & { kind(): K };
type Reads = typeof nodeFetch3;
type Call = nodeFetch3.NodeFetchCall;
type Binding = nodeFetch3.NodeFetchBinding;

/** The tag of every comment this migration leaves. */
export const MARKER = "TODO(node-fetch-to-native):";
/** The comment above a binding or statement this migration could not move. */
export const TODO = `${MARKER} Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch.`;

/** The comment above each node-fetch binding of a file whose target permits a Node below 18. */
export function oldNodeTodo(source: string): string {
  return `${MARKER} Node <18 allowed by ${source.replace(/\*\//g, "* /").replace(/[\r\n\u2028\u2029]/g, " ")}; keep node-fetch.`;
}

export interface MigrateOptions {
  /** Evidence that the target runs a Node below 18 (see `oldNodeTarget`): bindings get the TODO naming it instead. */
  oldNode?: Evidence | null;
  /** The node-fetch major the app declares; it picks the model that reads the file. Default 3. */
  major?: 2 | 3;
}

export interface MigrateResult {
  changes: Edit[];
  /** Bindings whose calls all moved. */
  migrated: number;
  /** Statements that got a TODO. */
  flagged: number;
}

const METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
const FIELDS = new Set(["ok", "status", "statusText", "url", "redirected", "bodyUsed"]);
const REF_KINDS = new Set(["identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"]);

const kind = <K extends string>(n: Node | null | undefined, k: K): n is OfKind<K> => n?.kind() === k;
const children = (n: Node | null | undefined): Node[] => n?.children().filter((c) => c.isNamed()) ?? [];
const same = (a: Node | null | undefined, b: Node | null | undefined): boolean => !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
const plain = (n: Node | null | undefined): boolean => !!n && !n.children().some((c) => ["optional_chain", "?.", "type_arguments"].includes(c.kind()));

function walk(n: Node): Node[] {
  const all: Node[] = [];
  const stack = [n];
  while (stack.length) {
    const next = stack.pop()!;
    all.push(next);
    stack.push(...next.children());
  }
  return all;
}

function constDeclarator(n: Node | null | undefined): Node | undefined {
  if (!kind(n, "lexical_declaration") || !n.children().some((c) => c.kind() === "const")) return undefined;
  const parts = children(n);
  return parts.length === 1 && kind(parts[0], "variable_declarator") ? parts[0] : undefined;
}

function object(n: Node, reads: Reads): Map<string, Node> | null {
  if (!kind(n, "object")) return null;
  const props = new Map<string, Node>();
  for (const p of children(n)) {
    if (!kind(p, "pair")) return null;
    const key = p.field("key");
    const val = p.field("value");
    const name = kind(key, "property_identifier") ? key.text() : reads.literal(key);
    if (name === null || !/^[A-Za-z0-9-]+$/.test(name) || !val || props.has(name)) return null;
    props.set(name, val);
  }
  return props;
}

/** Init options native fetch treats as node-fetch does: a literal method, `redirect` follow or error, a string body, a few literal headers. */
function allowedOptions(opts: Node, reads: Reads): boolean {
  const props = object(opts, reads);
  if (!props || [...props.keys()].some((k) => !["method", "headers", "body", "redirect"].includes(k))) return false;
  const method = props.get("method");
  const redirect = props.get("redirect");
  const methodName = reads.literal(method)?.toUpperCase();
  if (method && (!methodName || !METHODS.has(methodName))) return false;
  if (redirect && !["follow", "error"].includes(reads.literal(redirect) ?? "")) return false;
  const body = props.get("body");
  if (body && (reads.literal(body) === null || !methodName || ["GET", "HEAD"].includes(methodName))) return false;
  const headers = props.get("headers");
  if (!headers) return true;
  const entries = object(headers, reads);
  if (!entries) return false;
  const names = new Set<string>();
  for (const [key, val] of entries) {
    const lower = key.toLowerCase();
    const text = reads.literal(val);
    if (names.has(lower) || !/^(accept|accept-language|content-type|user-agent|x-[a-z0-9-]+)$/.test(lower) || text === null || !/^[\x20-\x7e]*$/.test(text) || text.trim() !== text) return false;
    names.add(lower);
  }
  return true;
}

function asMember(self: Node): Node | undefined {
  const m = self.parent();
  return kind(m, "member_expression") && same(m.field("object"), self) && plain(m) ? m : undefined;
}
function asCall(member: Node): Node | undefined {
  const call = member.parent();
  return kind(call, "call_expression") && same(call.field("function"), member) && plain(call) ? call : undefined;
}
function readOnly(n: Node): boolean {
  let child = n;
  let p = child.parent();
  while (p && ["parenthesized_expression", "array_pattern", "object_pattern", "pair_pattern", "assignment_pattern", "rest_pattern"].includes(p.kind())) {
    child = p;
    p = p.parent();
  }
  if (!p) return true;
  if (["assignment_expression", "augmented_assignment_expression", "for_in_statement"].includes(p.kind()) && same(p.field("left"), child)) return false;
  return p.kind() !== "update_expression" && !(p.kind() === "unary_expression" && p.children().some((c) => c.kind() === "delete"));
}

/** A read of a response that native fetch answers the same way: `json()`, `text()`, `headers.get`/`has` of a literal name (not Set-Cookie), or a read-only field. */
function responseRead(ref: Node, reads: Reads): boolean {
  const member = asMember(ref);
  if (!member) return false;
  const property = member.field("property")?.text();
  if (property === "json" || property === "text") {
    const call = asCall(member);
    return !!call && children(call.field("arguments")).length === 0;
  }
  if (property === "headers") {
    const header = asMember(member);
    const operation = header?.field("property")?.text();
    const call = header ? asCall(header) : undefined;
    const args = children(call?.field("arguments"));
    const name = reads.literal(args[0])?.toLowerCase();
    return !!call && ["get", "has"].includes(operation ?? "") && args.length === 1 && !!name && /^[a-z0-9-]+$/.test(name) && name !== "set-cookie";
  }
  return !!property && FIELDS.has(property) && readOnly(member) && !asCall(member);
}

function safeResponse(call: Call, reads: Reads): boolean {
  const uses = reads.responseUses(call);
  if (!uses) return false;
  const { via, node, name } = call.response;
  const own = via === "then" ? uses.filter((n) => !same(n, name)) : uses;
  if (!own.length) return false;
  const body = via === "then" ? node!.field("body") : null;
  return own.every((n) => (!body || (n.range().start.index >= body.range().start.index && n.range().end.index <= body.range().end.index)) && responseRead(n, reads));
}

function supportedCall(ref: Node, binding: Binding, body: Node[], reads: Reads): boolean {
  const call = reads.callAt(ref, binding);
  if (!call) return false;
  const args = call.args;
  if (!args.length || args.length > 2 || walk(args[0]!).some((n) => n.kind() === "spread_element") || ["object", "array", "arrow_function", "function_expression", "number", "null", "false", "true"].includes(args[0]!.kind())) return false;
  const url = reads.literal(args[0]);
  if (kind(args[0], "string") && (url === null || !/^https?:\/\/[^\s@]+(?:\/|$)/i.test(url))) return false;
  if (args[0]!.kind() === "new_expression" && !["URL", "globalThis.URL"].includes(args[0]!.field("constructor")?.text() ?? "")) return false;
  let opts: Node | undefined = args[1];
  if (kind(opts, "identifier")) {
    const name = opts;
    const prior = body.find((n) => {
      const d = constDeclarator(n);
      return d?.field("name")?.text() === name.text() && d.range().end.index < call.node.range().start.index && !d.field("type");
    });
    const d = constDeclarator(prior);
    if (!d || reads.sameNamed(d.field("name")!).length !== 1) return false;
    opts = d.field("value") ?? undefined;
  }
  return (!args[1] || (!!opts && allowedOptions(opts, reads))) && safeResponse(call, reads);
}

function topLevel(n: Node, program: Node): Node {
  let top = n;
  for (let up = top.parent(); up && !same(up, program); up = up.parent()) top = up;
  return top;
}

/**
 * Moves one file's node-fetch calls to `globalThis.fetch` and removes their binding, only when every use of the
 * binding moves; flags the rest with one TODO per statement.
 */
export function migrateFile(root: Node, options: MigrateOptions = {}): MigrateResult {
  const reads: Reads = options.major === 2 ? (nodeFetch2 as unknown as Reads) : nodeFetch3;
  const program = root.getRoot().root();
  const bindings = reads.findBindings(program);
  if (!bindings.length) return { changes: [], migrated: 0, flagged: 0 };
  const all = walk(program);
  const refs = all.filter((n) => REF_KINDS.has(n.kind()));
  const body = children(program);
  const safeRequire = !refs.some((n) => n.text() === "require" && !same(n.parent()?.field("function"), n));
  const safe = !refs.some((n) => n.text() === "globalThis" || n.text() === "eval" || /\\[ux]/.test(n.text())) && !all.some((n) => ["ERROR", "with_statement"].includes(n.kind()));
  const old = options.oldNode ?? null;
  const edits: Edit[] = [];
  const converted = new Set<number>();
  let migrated = 0;
  for (const n of body) {
    const b = bindings.find((x) => same(x.statement, n) && x.simple && x.name && (x.form === "import-default" || (safeRequire && (x.form === "require" || x.form === "require-default"))));
    if (!b || (n.prev()?.kind() === "comment" && /@ts-|eslint-|biome-ignore|prettier-ignore/.test(n.prev()?.text() ?? ""))) continue;
    const uses = reads.usesOf(b);
    if (old || !safe || !uses.length || !uses.every((r) => supportedCall(r, b, body, reads))) continue;
    converted.add(n.range().start.index);
    migrated++;
    const previous = n.prev();
    if (previous?.kind() === "comment" && previous.text().startsWith(`/* ${MARKER} Node <18 allowed by `) && previous.text().endsWith("; keep node-fetch. */")) edits.push(previous.replace(""));
    let prev = n.prev();
    let next = n.next();
    while (prev?.kind() === "comment") prev = prev.prev();
    while (next?.kind() === "comment") next = next.next();
    const separator = prev && next && !prev.text().trimEnd().endsWith(";") && /^[([+`/-]/.test(next.text().trimStart()) ? ";" : "";
    edits.push(n.replace(separator), ...uses.map((r) => replaceCalleeWithFetch(r, true)));
  }
  const flagged = new Set<number>();
  for (const b of bindings) {
    const top = topLevel(b.node, program);
    const i = top.range().start.index;
    if (converted.has(i) || flagged.has(i) || top.prev()?.text().includes(MARKER)) continue;
    flagged.add(i);
    edits.push(insertBefore(top, `/* ${old ? oldNodeTodo(old.source) : TODO} */`));
  }
  return { changes: edits, migrated, flagged: flagged.size };
}

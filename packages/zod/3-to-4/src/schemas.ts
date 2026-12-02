import type { SgNode } from "codemod/ast-grep";
import { code, insertBefore, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { zod as zod3, type Schema } from "@codemod-models/zod-3";

import { namedChildren, namespaceOfCallee, within, type ManualStep } from "./shared.ts";

export interface MigrateSchemasOptions {
  /**
   * What `.uuid()` becomes. Zod 3's `.uuid()` accepts any 8-4-4-4-12 hex
   * string; Zod 4's checks RFC 9562 versions and variants. `"guid"` (the
   * default) keeps Zod 3's check; `"uuid"` takes the stricter one.
   */
  uuid?: "guid" | "uuid";
}

const TRANSFORMING = new Set(["transform", "pipe", "preprocess"]);
const OPTIONAL_FACTORIES: Record<string, string> = { ostring: "string", onumber: "number", oboolean: "boolean" };
const RECORD_KEY_ENUMS = new Set(["enum", "nativeEnum", "literal"]);
/** Methods a union (what `.ip()` and `.cidr()` become) has as well. */
const UNION_METHODS = new Set([
  "optional", "nullable", "nullish", "default", "catch", "describe", "refine", "superRefine", "transform",
  "array", "or", "and", "pipe", "brand", "readonly", "parse", "safeParse", "parseAsync", "safeParseAsync", "spa",
]);

/**
 * Schema APIs Zod 4 removes or changes, rewritten to keep Zod 3's behaviour:
 *
 * - `.default(v)` after a `.transform()`/`.pipe()` (or on `z.preprocess`)
 *   becomes `.prefault(v)`: Zod 3 parsed the default, Zod 4 returns it as is.
 * - `z.record(V)` becomes `z.record(z.string(), V)`, and a record keyed by
 *   an enum or literal becomes `z.partialRecord(...)` (Zod 4's `z.record`
 *   requires every key).
 * - `.uuid()` becomes `.guid()` (see `uuid`).
 * - `.ip()`/`.cidr()` on `z.string()` become `z.union([z.ipv4(), z.ipv6()])`
 *   (or `z.ipv4()` for `{ version: "v4" }`), and the same for CIDR.
 * - `.nonstrict()` becomes `.passthrough()`; `.Enum` and `.Values` become `.enum`.
 * - `z.ostring()`, `z.onumber()`, `z.oboolean()` become `z.string().optional()`...
 * - `.safe()` becomes `.min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER)`
 *   (Zod 4's `.safe()` also requires an integer).
 * - `z.function().args(A).returns(R)` and `z.function(z.tuple([A]), R)` become
 *   `z.function({ input: [A], output: R })`.
 * - A `fatal` issue added in `superRefine` becomes `continue: false`.
 *
 * What it can't move is listed by `findManualSteps`.
 */
export function migrateSchemas(node: SgNode, options: MigrateSchemasOptions = {}): CommitChange[] {
  return schemas(node, options, []);
}

export function schemas(node: SgNode, options: MigrateSchemasOptions, manual: ManualStep[]): CommitChange[] {
  const z3 = zod3({ checkVersion: false });
  const edits: CommitChange[] = [];
  const uuid = options.uuid ?? "guid";

  for (const schema of z3.findSchemas(node)) {
    const ns = namespaceOfCallee(schema.calleeNode);
    const own = schema.methods.filter((m) => within(m.node, schema.node) && !(schema.baseNode && within(m.node, schema.baseNode)));

    let transformed = TRANSFORMING.has(schema.type);
    for (const method of schema.methods) {
      if (method.name === "default" && transformed && own.includes(method)) edits.push(replace(method.nameNode, "prefault"));
      if (TRANSFORMING.has(method.name)) transformed = true;
    }

    if (schema.baseNode) continue;
    if (schema.type === "record" && ns) edits.push(...recordEdits(schema, ns, z3.isSchema, z3.schemaOf));
    if (schema.type in OPTIONAL_FACTORIES && ns) {
      edits.push(replace(schema.factoryNode, code`${ns}.${OPTIONAL_FACTORIES[schema.type]}(${schema.argumentNodes}).optional()`));
    }
    if (schema.type === "function") {
      const fn = ns ? functionEdits(schema, ns) : null;
      if (fn) edits.push(...fn);
      else manual.push({ node: schema.node, api: "z.function()", reason: "its arguments and return schema can't be read; write z.function({ input: [...], output })" });
      const parent = schema.node.parent();
      if (parent?.is("pair") || parent?.is("arguments")) {
        manual.push({ node: schema.node, api: "z.function() as a schema", reason: "Zod 4's z.function() makes a function factory; check this field against your zod version, or use z.custom<(...args) => R>()" });
      }
    }
  }

  for (const call of z3.findMethodCalls(node)) {
    const { name, schema } = call;
    if (name === "uuid" && uuid === "guid" && schema.type === "string") edits.push(replace(call.nameNode, "guid"));
    else if (name === "nonstrict") edits.push(replace(call.nameNode, "passthrough"));
    else if ((name === "ip" || name === "cidr") && schema.type === "string") {
      const edit = addressEdit(call.node, call.receiverNode, call.argumentNodes, schema, name);
      if (edit) edits.push(edit);
      else manual.push({ node: call.node, api: `.${name}()`, reason: `Zod 4 has no .${name}(); use z.${name === "ip" ? "ipv4" : "cidrv4"}(), z.${name === "ip" ? "ipv6" : "cidrv6"}() or a union of both (only a .${name}() called directly on z.string() is rewritten)` });
    } else if (name === "safe" && schema.type === "number") {
      if (call.argumentNodes.length) manual.push({ node: call.node, api: ".safe()", reason: "Zod 4's .safe() also requires an integer; use .min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER) with your message" });
      else edits.push(replace(call.node, code`${call.receiverNode}.min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER)`));
    } else if (name === "deepPartial") {
      manual.push({ node: call.node, api: ".deepPartial()", reason: "Zod 4 has no .deepPartial(); make each nested object .partial() where you need it" });
    }
  }

  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    const property = member.field("property");
    if (property?.text() !== "Enum" && property?.text() !== "Values") continue;
    const schema = z3.schemaOf(member.field("object"));
    if (schema?.type === "enum" || schema?.type === "nativeEnum") edits.push(replace(property, "enum"));
  }

  for (const refinement of z3.findRefinements(node)) {
    if (refinement.kind !== "superRefine" || !refinement.fnNode) continue;
    edits.push(...fatalEdits(refinement.fnNode));
    const ctx = ctxName(refinement.fnNode);
    for (const member of ctx ? refinement.fnNode.findAll({ rule: { kind: "member_expression" } }) : []) {
      if (member.field("object")?.text() === ctx && member.field("property")?.text() === "path") {
        manual.push({ node: member, api: "ctx.path", reason: "Zod 4's refinement context has no path; set path on the issue you add" });
      }
    }
  }
  return edits;
}

function recordEdits(schema: Schema, ns: string, isSchema: (n: SgNode) => boolean, schemaOf: (n: SgNode) => Schema | null): CommitChange[] {
  const [first, second] = schema.argumentNodes;
  if (!first) return [];
  // insertBefore() adds no comma before a list's only item, so the key goes in as text.
  if (!second || !isSchema(second)) {
    const edit = insertBefore(first, `${ns}.string()`) as { startPos: number; endPos: number; insertedText: string };
    edit.startPos = edit.endPos = first.range().start.index;
    edit.insertedText = `${ns}.string(), `;
    return [edit as unknown as CommitChange];
  }
  const key = schemaOf(first);
  const enumKey = key && (RECORD_KEY_ENUMS.has(key.type) || (key.type === "union" && unionOfLiterals(key, schemaOf)));
  if (enumKey && schema.calleeNode.is("member_expression")) return [replace(schema.calleeNode.field("property")!, "partialRecord")];
  return [];
}

function unionOfLiterals(union: Schema, schemaOf: (n: SgNode) => Schema | null): boolean {
  const list = union.argumentNodes[0];
  if (!list?.is("array")) return false;
  return namedChildren(list).every((item) => schemaOf(item)?.type === "literal");
}

function functionEdits(schema: Schema, ns: string): CommitChange[] | null {
  const leading: typeof schema.methods = [];
  for (const method of schema.methods) {
    if (method.name !== "args" && method.name !== "returns") break;
    leading.push(method);
  }
  const args = leading.filter((m) => m.name === "args").pop();
  const returns = leading.filter((m) => m.name === "returns").pop();
  const [tuple, output] = schema.argumentNodes;
  if (!leading.length && !tuple) return [];
  if (leading.length && schema.argumentNodes.length) return null;
  const input = args ? code`[${args.argumentNodes}]` : tuple ? tupleItems(tuple) : null;
  const target = leading.length ? leading[leading.length - 1]!.node : schema.factoryNode;
  const out = returns ? returns.argumentNodes[0] : output;
  if (input && out) return [replace(target, code`${ns}.function({ input: ${input}, output: ${out} })`)];
  if (input) return [replace(target, code`${ns}.function({ input: ${input} })`)];
  if (out) return [replace(target, code`${ns}.function({ output: ${out} })`)];
  return [];
}

/** `z.tuple([A, B])` as `[A, B]` (Zod 4 takes the list), or the tuple schema itself. */
function tupleItems(tuple: SgNode): ReturnType<typeof code> | SgNode {
  const call = tuple.is("call_expression") ? tuple : null;
  const items = call ? namedChildren(call.field("arguments")) : [];
  if (call && call.field("function")?.text().endsWith(".tuple") && items.length === 1 && items[0]!.is("array")) return items[0]!;
  return tuple;
}

function addressEdit(call: SgNode, receiver: SgNode, args: SgNode[], schema: Schema, name: "ip" | "cidr"): CommitChange | null {
  if (schema.methods.length || schema.argumentNodes.length || schema.baseNode || !receiver.equals(schema.factoryNode)) return null;
  const ns = namespaceOfCallee(schema.calleeNode);
  if (!ns) return null;
  let version: string | null = null;
  let error: SgNode | null = null;
  if (args.length > 1) return null;
  if (args[0]) {
    if (!args[0].is("object")) return null;
    for (const entry of namedChildren(args[0])) {
      const key = entry.is("pair") ? entry.field("key")?.text().replace(/['"]/g, "") : null;
      const value = entry.field("value");
      if (key === "version" && value?.is("string")) version = value.text().slice(1, -1);
      else if (key === "message" && value) error = value;
      else return null;
    }
  }
  const [v4, v6] = name === "ip" ? ["ipv4", "ipv6"] : ["cidrv4", "cidrv6"];
  const params = error ? code`{ error: ${error} }` : null;
  if (version === "v4" || version === "v6") {
    const factory = version === "v4" ? v4 : v6;
    return replace(call, params ? code`${ns}.${factory}(${params})` : code`${ns}.${factory}()`);
  }
  if (version !== null) return null;
  if (!followedOnlyBy(call, UNION_METHODS)) return null;
  return replace(call, params ? code`${ns}.union([${ns}.${v4}(), ${ns}.${v6}()], ${params})` : code`${ns}.union([${ns}.${v4}(), ${ns}.${v6}()])`);
}

function followedOnlyBy(call: SgNode, allowed: Set<string>): boolean {
  let current = call;
  for (;;) {
    const member = current.parent();
    if (!member?.is("member_expression") || !member.field("object")?.equals(current)) return true;
    const property = member.field("property")?.text() ?? "";
    if (!allowed.has(property)) return false;
    const next = member.parent();
    if (!next?.is("call_expression")) return true;
    current = next;
  }
}

function ctxName(fnNode: SgNode): string | null {
  const params = namedChildren(fnNode.field("parameters"));
  const ctx = params[1]?.is("required_parameter") ? params[1].field("pattern") : params[1];
  return ctx?.is("identifier") ? ctx.text() : null;
}

/** `ctx.addIssue({ ..., fatal: true })` in a superRefine becomes `continue: false`. */
function fatalEdits(fnNode: SgNode): CommitChange[] {
  const ctxText = ctxName(fnNode);
  if (!ctxText) return [];
  const edits: CommitChange[] = [];
  for (const call of fnNode.findAll({ rule: { kind: "call_expression" } })) {
    if (call.field("function")?.text() !== `${ctxText}.addIssue`) continue;
    const object = namedChildren(call.field("arguments"))[0];
    if (!object?.is("object")) continue;
    for (const entry of namedChildren(object)) {
      if (!entry.is("pair") || entry.field("key")?.text() !== "fatal") continue;
      const value = entry.field("value")!;
      if (value.text() !== "true" && value.text() !== "false") continue;
      edits.push(replace(entry.field("key")!, "continue"), replace(value, value.text() === "true" ? "false" : "true"));
    }
  }
  return edits;
}

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import { apiOf, languageOf, namedChildren, strip } from "./bindings.ts";
import { argsOf, findMethodCalls, findSchemas, PARAMS_INDEX, schemaOf } from "./schemas.ts";
import { propertyKey, staticValue } from "./values.ts";

export interface ErrorCustomization {
  /** The `key: value` pair, the message string, or the `z.config(...)` argument. */
  node: SgNode;
  /**
   * `error`: an `error` param (a string or a function of the issue), or a
   * bare string argument (`.min(5, "Too short")`).
   * `message`: the deprecated `message` param.
   * `globalError` / `localeError`: `z.config({ customError })` / `z.config({ localeError })`.
   * `locale`: `z.config(z.locales.fr())`.
   */
  kind: "error" | "message" | "globalError" | "localeError" | "locale";
  valueNode: SgNode;
  /** The call the customization belongs to. */
  callNode: SgNode;
  /** The factory, method or function: `string`, `min`, `minLength`, `refine`, `parse`, `config`. */
  owner: string;
  /** The message, when it is a literal string (through `const`s). */
  message: string | null;
  /** True for a bare string argument (`.min(5, "Too short")`). */
  shorthand: boolean;
}

/** Methods that take a message, and the argument index it goes in. */
export const MESSAGE_INDEX: Record<string, number> = {
  email: 0, url: 0, emoji: 0, uuid: 0, guid: 0, nanoid: 0, cuid: 0, cuid2: 0, ulid: 0, xid: 0, ksuid: 0,
  base64: 0, base64url: 0, jwt: 0, e164: 0, ipv4: 0, ipv6: 0, cidrv4: 0, cidrv6: 0, datetime: 0,
  date: 0, time: 0, duration: 0, int: 0, positive: 0, negative: 0, nonpositive: 0, nonnegative: 0,
  finite: 0, safe: 0, nonempty: 0, lowercase: 0, uppercase: 0, nonoptional: 0,
  min: 1, max: 1, length: 1, gt: 1, gte: 1, lt: 1, lte: 1, multipleOf: 1, step: 1, regex: 1,
  includes: 1, startsWith: 1, endsWith: 1, size: 1, refine: 1,
};

/** Mini's check functions (`.check(z.minLength(5, "Too short"))`), and their message's argument index. */
export const CHECK_MESSAGE_INDEX: Record<string, number> = {
  minLength: 1, maxLength: 1, length: 1, lt: 1, lte: 1, gt: 1, gte: 1, minimum: 1, maximum: 1,
  positive: 0, negative: 0, nonpositive: 0, nonnegative: 0, multipleOf: 1, regex: 1, lowercase: 0,
  uppercase: 0, includes: 1, startsWith: 1, endsWith: 1, minSize: 1, maxSize: 1, size: 1, mime: 1,
  refine: 1,
};

const PARAM_KINDS = ["error", "message"] as const;
const PARSE_METHODS = [
  "parse", "safeParse", "parseAsync", "safeParseAsync", "spa",
  "decode", "safeDecode", "decodeAsync", "safeDecodeAsync", "encode", "safeEncode", "encodeAsync", "safeEncodeAsync",
];

/** Every custom error message, error function and error config under `node`, in source order. */
export function findErrorCustomizations(node: SgNode): ErrorCustomization[] {
  const out: ErrorCustomization[] = [];
  for (const schema of findSchemas(node)) {
    let index = PARAMS_INDEX[schema.type];
    if (schema.type === "tuple") index = strip(schema.argumentNodes[1])?.is("object") ? 1 : 2;
    const params = index === undefined ? null : schema.argumentNodes[index];
    if (params && schema.baseNode === null) collect(out, params, schema.factoryNode, schema.type);
  }
  for (const call of findMethodCalls(node)) {
    const index = MESSAGE_INDEX[call.name];
    if (index !== undefined && call.argumentNodes[index]) collect(out, call.argumentNodes[index], call.node, call.name);
    if (PARSE_METHODS.includes(call.name) && call.argumentNodes[1]) collect(out, call.argumentNodes[1], call.node, call.name, false);
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const text = callee?.text() ?? "";
    const last = text.split(".").pop() ?? "";
    if (last !== "config" && CHECK_MESSAGE_INDEX[last] === undefined) continue;
    const api = apiOf(callee);
    if (!api) continue;
    const args = argsOf(call);
    if (api.name === "config") collectConfig(out, args[0], call);
    else if (CHECK_MESSAGE_INDEX[api.name] !== undefined && args[CHECK_MESSAGE_INDEX[api.name]]) {
      collect(out, args[CHECK_MESSAGE_INDEX[api.name]], call, api.name);
    }
  }
  const seen = new Set<string>();
  return out
    .filter((c) => {
      const key = `${c.node.range().start.index}:${c.kind}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function collect(out: ErrorCustomization[], argument: SgNode, callNode: SgNode, owner: string, allowString = true): void {
  const node = strip(argument);
  if (!node) return;
  if (allowString && (node.is("string") || node.is("template_string"))) {
    const value = staticValue(node);
    out.push({ node, kind: "error", valueNode: node, callNode, owner, message: value.known && typeof value.value === "string" ? value.value : null, shorthand: true });
    return;
  }
  if (!node.is("object")) return;
  for (const entry of namedChildren(node)) {
    const pair = entry.is("pair") ? entry : null;
    const key = pair ? propertyKey(pair.field("key")) : entry.is("shorthand_property_identifier") ? entry.text() : null;
    if (!key || !(PARAM_KINDS as readonly string[]).includes(key)) continue;
    const valueNode = pair ? pair.field("value")! : entry;
    const value = staticValue(valueNode);
    out.push({
      node: entry,
      kind: key as ErrorCustomization["kind"],
      valueNode,
      callNode,
      owner,
      message: value.known && typeof value.value === "string" ? value.value : null,
      shorthand: false,
    });
  }
}

function collectConfig(out: ErrorCustomization[], argument: SgNode | undefined, callNode: SgNode): void {
  const node = strip(argument);
  if (!node) return;
  if (node.is("call_expression") && apiOf(node.field("function"))?.name.startsWith("locales.")) {
    out.push({ node, kind: "locale", valueNode: node, callNode, owner: "config", message: null, shorthand: false });
    return;
  }
  if (!node.is("object")) return;
  for (const entry of namedChildren(node)) {
    const key = entry.is("pair") ? propertyKey(entry.field("key")) : null;
    if (key !== "customError" && key !== "localeError") continue;
    const kind = key === "customError" ? "globalError" : "localeError";
    out.push({ node: entry, kind, valueNode: entry.field("value")!, callNode, owner: "config", message: null, shorthand: false });
  }
}

export interface ErrorUse {
  /** The member access (`result.error.issues`), its call when called, or the function call. */
  node: SgNode;
  /**
   * A member (`issues`, `format`, `flatten`, `addIssue`, `addIssues`,
   * `message`) or a function given the error (`treeifyError`,
   * `flattenError`, `formatError`, `prettifyError`).
   */
  member: string;
  /** The ZodError expression. */
  errorNode: SgNode;
  called: boolean;
  via: "member" | "function";
}

const ERROR_MEMBERS = ["issues", "format", "flatten", "addIssue", "addIssues", "message"];
const ERROR_FUNCTIONS = ["treeifyError", "flattenError", "formatError", "prettifyError"];

/**
 * Every use of a ZodError under `node`: calls of `z.treeifyError(e)` and its
 * siblings, and members of a value known to be a ZodError from the code
 * alone: `.error` of a safe parse's result (directly, through a variable, or
 * destructured), a value narrowed by `instanceof ZodError`, a parameter or
 * variable typed `ZodError`, or `new ZodError(...)`.
 */
export function findErrorUses(node: SgNode): ErrorUse[] {
  const out: ErrorUse[] = [];
  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    const name = member.field("property")?.text() ?? "";
    if (!ERROR_MEMBERS.includes(name)) continue;
    const errorNode = member.field("object")!;
    if (!isZodError(errorNode, member)) continue;
    const parent = member.parent();
    const called = !!parent?.is("call_expression") && parent.field("function")?.equals(member) === true;
    out.push({ node: called ? parent! : member, member: name, errorNode, called, via: "member" });
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const last = callee?.text().split(".").pop() ?? "";
    if (!ERROR_FUNCTIONS.includes(last)) continue;
    const name = apiOf(callee)?.name;
    const errorNode = argsOf(call)[0];
    if (!name || !ERROR_FUNCTIONS.includes(name) || !errorNode) continue;
    out.push({ node: call, member: name, errorNode, called: true, via: "function" });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** True when `expr` (used at `at`) is a ZodError by the rules of `findErrorUses`. */
export function isZodError(expr: SgNode, at: SgNode = expr): boolean {
  const node = strip(expr);
  if (!node) return false;
  if (node.is("new_expression")) return isZodErrorClass(node.field("constructor"));
  if (node.is("member_expression")) {
    return node.field("property")?.text() === "error" && isSafeParseResult(node.field("object"));
  }
  if (!node.is("identifier")) return false;
  if (isNarrowed(node, at)) return true;
  const definition = symbols(languageOf(node)).definition.get(node)?.[0]?.node;
  if (!definition) return false;
  // `(error: ZodError)`, `const e: z.ZodError = ...`
  const owner = definition.is("identifier") ? definition.parent() : definition;
  const annotation = owner?.field("type") ?? owner?.children().find((c) => c.is("type_annotation"));
  if (annotation && typeNames(annotation).some(isZodErrorClass)) return true;
  // `const { error } = schema.safeParse(x)`
  const declarator = definition.is("variable_declarator") ? definition : definition.ancestors().find((a) => a.is("variable_declarator"));
  const pattern = declarator?.field("name");
  if (pattern?.is("object_pattern") && isSafeParseCall(declarator!.field("value"))) {
    for (const property of pattern.children()) {
      if (property.is("shorthand_property_identifier_pattern") && property.text() === "error" && node.text() === "error") return true;
      if (property.is("pair_pattern") && property.field("key")?.text() === "error" && property.field("value")?.text() === node.text()) return true;
    }
  }
  if (pattern?.is("identifier") && declarator) {
    const value = strip(declarator.field("value"));
    if (value?.is("new_expression")) return isZodErrorClass(value.field("constructor"));
  }
  return false;
}

function isSafeParseResult(expr: SgNode | null | undefined): boolean {
  const node = strip(expr);
  if (!node) return false;
  if (isSafeParseCall(node)) return true;
  if (!node.is("identifier")) return false;
  const definition = symbols(languageOf(node)).definition.get(node)?.[0]?.node;
  const declarator = definition?.is("variable_declarator") ? definition : definition?.ancestors().find((a) => a.is("variable_declarator"));
  return !!declarator && declarator.field("name")?.is("identifier") === true && isSafeParseCall(declarator.field("value"));
}

const SAFE_METHODS = ["safeParse", "safeParseAsync", "spa", "safeDecode", "safeDecodeAsync", "safeEncode", "safeEncodeAsync"];

function isSafeParseCall(expr: SgNode | null | undefined): boolean {
  const node = strip(expr);
  if (!node?.is("call_expression")) return false;
  const callee = node.field("function");
  const method = callee?.is("member_expression") ? callee.field("property")?.text() : null;
  return !!method && SAFE_METHODS.includes(method) && schemaOf(callee!.field("object")) !== null;
}

/** `if (e instanceof ZodError) { ...e... }` or `e instanceof ZodError && ...e...`. */
function isNarrowed(name: SgNode, at: SgNode): boolean {
  for (const ancestor of at.ancestors()) {
    let condition: SgNode | null = null;
    if (ancestor.is("if_statement")) {
      const consequence = ancestor.field("consequence");
      if (!consequence || !within(at, consequence)) continue;
      condition = ancestor.field("condition");
    } else if (ancestor.is("binary_expression") && ancestor.field("operator")?.text() === "&&") {
      const right = ancestor.field("right");
      if (!right || !within(at, right)) continue;
      condition = ancestor.field("left");
    } else if (ancestor.is("ternary_expression")) {
      const consequence = ancestor.field("consequence");
      if (!consequence || !within(at, consequence)) continue;
      condition = ancestor.field("condition");
    } else continue;
    for (const test of condition?.findAll({ rule: { kind: "binary_expression" } }) ?? []) {
      if (test.field("operator")?.text() !== "instanceof") continue;
      if (strip(test.field("left"))?.text() === name.text() && isZodErrorClass(test.field("right"))) return true;
    }
  }
  return false;
}

function within(node: SgNode, container: SgNode): boolean {
  const a = node.range();
  const b = container.range();
  return a.start.index >= b.start.index && a.end.index <= b.end.index;
}

function typeNames(annotation: SgNode): SgNode[] {
  return annotation.findAll({ rule: { any: [{ kind: "type_identifier" }, { kind: "nested_type_identifier" }] } })
    .filter((n) => !n.parent()?.is("nested_type_identifier"));
}

function isZodErrorClass(expr: SgNode | null | undefined): boolean {
  return apiOf(expr)?.name === "ZodError";
}

export interface IssueCode {
  /** `z.ZodIssueCode.invalid_format`, or the string compared with an issue's `code`. */
  node: SgNode;
  code: string;
  /** False for `ZodIssueCode.x`, true for a string literal. */
  literal: boolean;
}

/** Zod 4's issue codes. */
export const ISSUE_CODES = [
  "invalid_type", "too_big", "too_small", "invalid_format", "not_multiple_of", "unrecognized_keys",
  "invalid_union", "invalid_key", "invalid_element", "invalid_value", "custom",
];

/**
 * Every issue code under `node`: members of the deprecated `ZodIssueCode`,
 * and strings that are compared with (or `case`d against) a `.code` and are
 * Zod 4 issue codes.
 */
export function findIssueCodes(node: SgNode): IssueCode[] {
  const out: IssueCode[] = [];
  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    const property = member.field("property")?.text();
    if (!property || !/ZodIssueCode$/.test(member.field("object")?.text() ?? "")) continue;
    if (apiOf(member.field("object"))?.name !== "ZodIssueCode") continue;
    out.push({ node: member, code: property, literal: false });
  }
  for (const test of node.findAll({ rule: { kind: "binary_expression" } })) {
    if (!["===", "!==", "==", "!="].includes(test.field("operator")?.text() ?? "")) continue;
    const [left, right] = [strip(test.field("left")), strip(test.field("right"))];
    const literal = isCodeAccess(left) ? right : isCodeAccess(right) ? left : null;
    pushLiteral(out, literal);
  }
  for (const switchNode of node.findAll({ rule: { kind: "switch_statement" } })) {
    const value = namedChildren(switchNode.field("value"))[0] ?? switchNode.field("value");
    if (!isCodeAccess(strip(value))) continue;
    for (const kase of switchNode.findAll({ rule: { kind: "switch_case" } })) pushLiteral(out, strip(kase.field("value")));
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function isCodeAccess(node: SgNode | null): boolean {
  return !!node?.is("member_expression") && node.field("property")?.text() === "code";
}

function pushLiteral(out: IssueCode[], node: SgNode | null | undefined): void {
  if (!node?.is("string")) return;
  const value = staticValue(node);
  if (value.known && typeof value.value === "string" && ISSUE_CODES.includes(value.value)) {
    out.push({ node, code: value.value, literal: true });
  }
}

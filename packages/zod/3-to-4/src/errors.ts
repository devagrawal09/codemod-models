import type { SgNode } from "codemod/ast-grep";
import { code, freshName, remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { zod as zod3, type ErrorCustomization } from "@codemod-models/zod-3";

import { namedChildren, namespaceIn, namespaceOfCallee, quoted, type ManualStep } from "./shared.ts";

// ── Error params ───────────────────────────────────────────────────────────

/**
 * Zod 3's error params move to Zod 4's `error`:
 *
 * - `required_error` and `invalid_type_error` become one `error` function
 *   that tells a missing value from a wrong one (a `message` beside them
 *   wins, as it did).
 * - An `errorMap` (in params or a parse) and `z.setErrorMap(map)` become an
 *   `error` function and `z.config({ customError })`, when the map is an
 *   arrow returning `{ message }`; `ctx.defaultError` becomes `undefined`
 *   (Zod's own message) and `ctx.data` the issue's `input`.
 * - `refine(fn, (val) => ({ message }))` becomes
 *   `refine(fn, { error: (issue) => ... })`, reading `val` as `issue.input`.
 *
 * What it can't move is listed by `findManualSteps`. A lone `message` is
 * left: Zod 4 still reads it (the Zod 4 model's `replaceDeprecated` renames it).
 */
export function migrateErrorParams(node: SgNode): CommitChange[] {
  return errorParams(node, []);
}

const MAP_REASON = "it isn't an arrow returning { message } that reads only ctx.defaultError and ctx.data; rewrite it as an error function (issue) => message";

export function errorParams(node: SgNode, manual: ManualStep[]): CommitChange[] {
  const { findErrorCustomizations } = zod3({ checkVersion: false });
  const edits: CommitChange[] = [];
  const all = findErrorCustomizations(node);

  const byObject = new Map<number, ErrorCustomization[]>();
  for (const c of all) {
    if (c.kind !== "required_error" && c.kind !== "invalid_type_error" && !(c.kind === "message" && !c.shorthand)) continue;
    const object = c.node.parent();
    if (!object) continue;
    const key = object.range().start.index;
    byObject.set(key, [...(byObject.get(key) ?? []), c]);
  }
  for (const group of byObject.values()) {
    const required = group.find((c) => c.kind === "required_error");
    const invalid = group.find((c) => c.kind === "invalid_type_error");
    if (!required && !invalid) continue;
    const message = group.find((c) => c.kind === "message");
    if (message) {
      for (const c of [required, invalid]) if (c) edits.push(remove(c.node));
      continue;
    }
    const [first, second] = [required, invalid].filter(Boolean).sort((a, b) => a!.node.range().start.index - b!.node.range().start.index) as ErrorCustomization[];
    if (second) edits.push(remove(second.node));
    const issue = freshName(node, "issue");
    const value = code`(${issue}) => ${issue}.input === undefined ? ${required ? valueOf(required) : "undefined"} : ${invalid ? valueOf(invalid) : "undefined"}`;
    edits.push(...rename(first, "error", value));
  }

  for (const c of all) {
    if (c.kind === "errorMap") {
      const fn = errorFunction(c.valueNode);
      if (fn) edits.push(...rename(c, "error", fn.value), ...fn.edits);
      else manual.push({ node: c.node, api: "errorMap", reason: MAP_REASON });
    } else if (c.kind === "globalErrorMap") {
      const fn = errorFunction(c.valueNode);
      const callee = c.callNode.field("function");
      const ns = callee ? namespaceOfCallee(callee) : null;
      if (fn && callee && ns) {
        edits.push(replace(callee, `${ns}.config`), replace(c.valueNode, code`{ customError: ${fn.value} }`), ...fn.edits);
      } else manual.push({ node: c.callNode, api: "z.setErrorMap()", reason: `${MAP_REASON}, passed to z.config({ customError })` });
    } else if (c.kind === "paramsFunction") {
      const fn = refineParams(c.valueNode, node);
      if (fn) edits.push(replace(c.valueNode, fn.value), ...fn.edits);
      else manual.push({ node: c.valueNode, api: "refine params function", reason: "it isn't an arrow returning only { message }; pass { error: (issue) => message } and read the value as issue.input" });
    }
  }
  return edits;
}

function valueOf(c: ErrorCustomization): SgNode | string {
  return c.node.is("shorthand_property_identifier") ? c.node.text() : c.valueNode;
}

/** Rename a params key, giving it a new value. `code("key: v")` parses as a label, so key and value change apart. */
function rename(c: ErrorCustomization, key: string, value: ReturnType<typeof code>): CommitChange[] {
  if (c.node.is("pair")) return [replace(c.node.field("key")!, key), replace(c.valueNode, value)];
  // A shorthand property: `{ required_error }`.
  return [replace(c.node, code`${key}: ${value}`)];
}

interface Rewritten {
  value: ReturnType<typeof code>;
  edits: CommitChange[];
}

/**
 * An error map `(issue, ctx) => ({ message: E })` (or a body that only
 * returns that) as an error function `(issue) => E`, or null.
 */
export function errorFunction(fnNode: SgNode): Rewritten | null {
  const parts = arrowParts(fnNode);
  if (!parts || parts.params.length > 2) return null;
  const message = messageOf(parts.result);
  if (!message) return null;
  const [issueParam, ctxParam] = parts.params;
  if (issueParam && !issueParam.is("identifier")) return null;
  if (ctxParam && !ctxParam.is("identifier")) return null;
  const edits: CommitChange[] = [];
  if (ctxParam) {
    const ctx = ctxParam.text();
    const uses = parts.body.findAll({ rule: { kind: "identifier", regex: `^${ctx}$` } });
    for (const use of uses) {
      const member = use.parent();
      const property = member?.is("member_expression") && member.field("object")?.equals(use) ? member.field("property")?.text() : null;
      if (!member || !inside(member, message)) return null;
      if (property === "defaultError") edits.push(replace(member, "undefined"));
      else if (property === "data" && issueParam) edits.push(replace(member, code`${issueParam.text()}.input`));
      else return null;
    }
  }
  const value = issueParam ? code`(${issueParam.text()}) => ${message}` : code`() => ${message}`;
  return { value, edits };
}

/** `(val) => ({ message: E })` as `{ error: (issue) => E }` with `val` read as `issue.input`, or null. */
function refineParams(fnNode: SgNode, node: SgNode): Rewritten | null {
  const parts = arrowParts(fnNode);
  if (!parts || parts.params.length > 1) return null;
  const message = messageOf(parts.result);
  if (!message) return null;
  const [valueParam] = parts.params;
  if (valueParam && !valueParam.is("identifier")) return null;
  const issue = freshName(node, "issue");
  const edits: CommitChange[] = [];
  if (valueParam) {
    for (const use of parts.body.findAll({ rule: { kind: "identifier", regex: `^${valueParam.text()}$` } })) {
      if (!inside(use, message) || use.parent()?.is("shorthand_property_identifier")) return null;
      edits.push(replace(use, code`${issue}.input`));
    }
    if (parts.body.find({ rule: { kind: "shorthand_property_identifier", regex: `^${valueParam.text()}$` } })) return null;
  }
  return { value: code`{ error: (${issue}) => ${message} }`, edits };
}

function arrowParts(fnNode: SgNode): { params: SgNode[]; body: SgNode; result: SgNode } | null {
  if (!fnNode.is("arrow_function")) return null;
  const single = fnNode.field("parameter");
  const params = single ? [single] : namedChildren(fnNode.field("parameters")).map((p) => (p.is("required_parameter") ? p.field("pattern") ?? p : p));
  const body = fnNode.field("body");
  if (!body) return null;
  if (body.is("statement_block")) {
    const statements = namedChildren(body);
    if (statements.length !== 1 || !statements[0]!.is("return_statement")) return null;
    const returned = namedChildren(statements[0])[0];
    return returned ? { params, body, result: returned } : null;
  }
  return { params, body, result: body };
}

/** E in `{ message: E }` (parenthesized or not), when it is the object's only entry. */
function messageOf(result: SgNode): SgNode | null {
  let object: SgNode | null = result;
  while (object?.is("parenthesized_expression")) object = namedChildren(object)[0] ?? null;
  if (!object?.is("object")) return null;
  const entries = namedChildren(object);
  if (entries.length !== 1 || !entries[0]!.is("pair")) return null;
  const key = entries[0]!.field("key");
  if (key?.text().replace(/['"]/g, "") !== "message") return null;
  return entries[0]!.field("value");
}

function inside(inner: SgNode, outer: SgNode): boolean {
  const a = inner.range();
  const b = outer.range();
  return a.start.index >= b.start.index && a.end.index <= b.end.index;
}

// ── ZodError ───────────────────────────────────────────────────────────────

/**
 * Members Zod 4 removes from ZodError: `.errors` becomes `.issues`,
 * `.formErrors` becomes `z.flattenError(error)` and `.isEmpty` becomes
 * `.issues.length === 0`. (`.format()` and `.flatten()` still work in Zod 4;
 * the Zod 4 model's `replaceDeprecated` moves them to functions.)
 */
export function migrateErrorMembers(node: SgNode): CommitChange[] {
  const { findErrorUses } = zod3({ checkVersion: false });
  const edits: CommitChange[] = [];
  for (const use of findErrorUses(node)) {
    const member = use.node.is("call_expression") ? use.node.field("function")! : use.node;
    if (use.member === "errors") edits.push(replace(member.field("property")!, "issues"));
    else if (use.member === "formErrors") {
      const { name, edit } = namespaceIn(node);
      if (edit) edits.push(edit);
      edits.push(replace(member, code`${name}.flattenError(${use.errorNode})`));
    } else if (use.member === "isEmpty") edits.push(replace(member, code`${use.errorNode}.issues.length === 0`));
  }
  return edits;
}

// ── Issue codes ────────────────────────────────────────────────────────────

/** Zod 3 issue codes renamed in Zod 4. */
export const RENAMED_CODES: Record<string, string> = {
  invalid_string: "invalid_format",
  invalid_enum_value: "invalid_value",
  invalid_literal: "invalid_value",
  invalid_union_discriminator: "invalid_union",
  invalid_date: "invalid_type",
};

/** Zod 3 issue codes with no Zod 4 counterpart. */
export const REMOVED_CODES = ["invalid_arguments", "invalid_return_type", "invalid_intersection_types", "not_finite"];

/**
 * Issue codes Zod 4 renames, in `ZodIssueCode.x` members and in strings
 * compared with an issue's `code`: `invalid_string` → `invalid_format`,
 * `invalid_enum_value` and `invalid_literal` → `invalid_value`,
 * `invalid_union_discriminator` → `invalid_union`, `invalid_date` →
 * `invalid_type`. Removed codes are listed by `findManualSteps`.
 */
export function migrateIssueCodes(node: SgNode): CommitChange[] {
  return issueCodes(node, []);
}

export function issueCodes(node: SgNode, manual: ManualStep[]): CommitChange[] {
  const { findIssueCodes } = zod3({ checkVersion: false });
  const edits: CommitChange[] = [];
  for (const issueCode of findIssueCodes(node)) {
    const target = RENAMED_CODES[issueCode.code];
    if (REMOVED_CODES.includes(issueCode.code)) {
      manual.push({ node: issueCode.node, api: issueCode.code, reason: "Zod 4 has no such issue code; handle the issue another way" });
    }
    if (!target) continue;
    if (issueCode.literal) edits.push(replace(issueCode.node, quoted(issueCode.node, target)));
    else edits.push(replace(issueCode.node.field("property")!, target));
  }
  return edits;
}

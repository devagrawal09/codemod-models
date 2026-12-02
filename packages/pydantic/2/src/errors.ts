// ValidationError and the error machinery around it: building one with
// `ValidationError.from_exception_data`, raising `PydanticCustomError`,
// deprecated Pydantic 1 error classes, and `except ValidationError`.

import type { SgNode } from "codemod/ast-grep";

import { apiNamed, apiOf } from "./bindings.ts";
import { findCalls } from "./calls.ts";
import { keywordOf, namedChildren, positionalOf } from "./syntax.ts";

export type ErrorUseKind = "construct" | "customError" | "errorClass" | "catch";

export interface ErrorUse {
  /** The call, `class_definition` or `except_clause`. */
  node: SgNode;
  /**
   * `construct`: `ValidationError.from_exception_data(title, errors)`.
   * `customError`: `PydanticCustomError(type, template, ctx)` or
   * `PydanticKnownError(type, ctx)`. `errorClass`: a class that extends one
   * of Pydantic's error classes. `catch`: `except ValidationError`.
   */
  kind: ErrorUseKind;
  /** For `construct`, the errors list; for `customError`, the error type; for `errorClass`, the Pydantic base. */
  valueNode: SgNode | null;
  /** For `construct`, the title; for `customError`, the message template; for `catch`, the bound name. */
  targetNode: SgNode | null;
  /** For `customError`, the context dict. */
  contextNode: SgNode | null;
}

/** Every ValidationError construction, custom error, Pydantic error subclass and `except ValidationError` under `node`. */
export function findErrorUses(node: SgNode): ErrorUse[] {
  const out: ErrorUse[] = [];
  for (const call of findCalls(node, ["ValidationError.from_exception_data"])) {
    const [title, errors] = positionalOf(call.node);
    out.push({ node: call.node, kind: "construct", valueNode: errors ?? keywordOf(call.node, "line_errors"), targetNode: title ?? keywordOf(call.node, "title"), contextNode: null });
  }
  for (const call of findCalls(node, ["PydanticCustomError", "PydanticKnownError"])) {
    const args = positionalOf(call.node);
    const custom = call.name === "PydanticCustomError";
    out.push({
      node: call.node,
      kind: "customError",
      valueNode: args[0] ?? keywordOf(call.node, "error_type"),
      targetNode: custom ? args[1] ?? keywordOf(call.node, "message_template") : null,
      contextNode: (custom ? args[2] : args[1]) ?? keywordOf(call.node, "context"),
    });
  }
  const classes = node.is("class_definition") ? [node] : node.findAll({ rule: { kind: "class_definition" } });
  for (const cls of classes) {
    const base = namedChildren(cls.field("superclasses")).find((b) => {
      const api = apiOf(b);
      return !!api && api.name !== "*" && (api.module.endsWith(".errors") || /^Pydantic\w*Error(Mixin)?$/.test(api.name));
    });
    if (base) out.push({ node: cls, kind: "errorClass", valueNode: base, targetNode: null, contextNode: null });
  }
  for (const clause of node.findAll({ rule: { kind: "except_clause" } })) {
    const caught = namedChildren(clause).filter((c) => !c.is("block"));
    const types = caught.flatMap((c) => (c.is("as_pattern") ? namedChildren(c).slice(0, 1) : [c])).flatMap((c) => (c.is("tuple") ? namedChildren(c) : [c]));
    if (!types.some((t) => apiNamed(t, ["ValidationError"]))) continue;
    const alias = caught.find((c) => c.is("as_pattern"));
    const target = alias ? namedChildren(alias).find((c) => c.is("as_pattern_target")) ?? null : null;
    out.push({ node: clause, kind: "catch", valueNode: null, targetNode: target, contextNode: null });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

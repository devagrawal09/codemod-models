// ValidationError and the error machinery around it: constructing one from
// ErrorWrappers, Pydantic error classes, and `except ValidationError`.

import type { SgNode } from "codemod/ast-grep";

import { apiNamed, apiOf } from "./bindings.ts";
import { findCalls } from "./calls.ts";
import { keywordOf, namedChildren, positionalOf } from "./syntax.ts";

export type ErrorUseKind = "construct" | "wrapper" | "errorClass" | "catch";

export interface ErrorUse {
  /** The call, `class_definition` or `except_clause`. */
  node: SgNode;
  /**
   * `construct`: `ValidationError(errors, model)`. `wrapper`:
   * `ErrorWrapper(exc, loc)`. `errorClass`: a class that extends one of
   * Pydantic's error classes (`PydanticValueError`, `errors.MissingError`).
   * `catch`: `except ValidationError`.
   */
  kind: ErrorUseKind;
  /** For `construct`, the errors list; for `wrapper`, the exception; for `errorClass`, the Pydantic base. */
  valueNode: SgNode | null;
  /** For `construct`, the model; for `wrapper`, the `loc`; for `catch`, the bound name. */
  targetNode: SgNode | null;
  /** For `errorClass`: `code = "..."`'s value, and `msg_template`'s. */
  codeNode: SgNode | null;
  messageTemplateNode: SgNode | null;
}

/** Every ValidationError construction, ErrorWrapper, Pydantic error subclass and `except ValidationError` under `node`. */
export function findErrorUses(node: SgNode): ErrorUse[] {
  const out: ErrorUse[] = [];
  const empty = { codeNode: null, messageTemplateNode: null };
  for (const call of findCalls(node, ["ValidationError", "ErrorWrapper"])) {
    const [first, second] = positionalOf(call.node);
    if (call.name === "ValidationError") {
      out.push({ node: call.node, kind: "construct", valueNode: first ?? keywordOf(call.node, "errors"), targetNode: second ?? keywordOf(call.node, "model"), ...empty });
    } else {
      out.push({ node: call.node, kind: "wrapper", valueNode: first ?? keywordOf(call.node, "exc"), targetNode: second ?? keywordOf(call.node, "loc"), ...empty });
    }
  }
  const classes = node.is("class_definition") ? [node] : node.findAll({ rule: { kind: "class_definition" } });
  for (const cls of classes) {
    const base = namedChildren(cls.field("superclasses")).find((b) => {
      const api = apiOf(b);
      return !!api && (api.module.endsWith(".errors") || /^Pydantic(Value|Type)?Error(Mixin)?$/.test(api.name)) && api.name !== "*";
    });
    if (!base) continue;
    let codeNode: SgNode | null = null;
    let messageTemplateNode: SgNode | null = null;
    for (const statement of namedChildren(cls.field("body"))) {
      const assignment = statement.is("expression_statement") ? namedChildren(statement)[0] : null;
      if (!assignment?.is("assignment")) continue;
      const left = assignment.field("left")?.text();
      if (left === "code") codeNode = assignment.field("right");
      if (left === "msg_template") messageTemplateNode = assignment.field("right");
    }
    out.push({ node: cls, kind: "errorClass", valueNode: base, targetNode: null, codeNode, messageTemplateNode });
  }
  for (const clause of node.findAll({ rule: { kind: "except_clause" } })) {
    const caught = namedChildren(clause).filter((c) => !c.is("block"));
    const types = caught.flatMap((c) => (c.is("as_pattern") ? namedChildren(c).slice(0, 1) : [c])).flatMap((c) => (c.is("tuple") ? namedChildren(c) : [c]));
    if (!types.some((t) => apiNamed(t, ["ValidationError"]))) continue;
    const alias = caught.find((c) => c.is("as_pattern"));
    const target = alias ? namedChildren(alias).find((c) => c.is("as_pattern_target")) ?? null : null;
    out.push({ node: clause, kind: "catch", valueNode: null, targetNode: target, ...empty });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

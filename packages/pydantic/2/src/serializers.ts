// `@field_serializer`, `@model_serializer` and `@computed_field` on models.

import type { SgNode } from "codemod/ast-grep";

import { apiNamed } from "./bindings.ts";
import { findModels } from "./models.ts";
import { decoratorExpression, keywordOf, namedChildren, positionalOf, stringValue } from "./syntax.ts";

export interface Serializer {
  /** The `decorated_definition`. */
  node: SgNode;
  kind: "field" | "model";
  functionNode: SgNode;
  name: string;
  decoratorNode: SgNode;
  /** The fields a field serializer lists. */
  fields: string[];
  /** `mode=` (`plain` by default); null when not literal. */
  mode: "plain" | "wrap" | null;
  /** `when_used=` (`always` by default); null when not literal. */
  whenUsed: string | null;
  modelNode: SgNode;
}

export interface ComputedField {
  /** The `decorated_definition`. */
  node: SgNode;
  name: string;
  functionNode: SgNode;
  decoratorNode: SgNode;
  /** The function's return annotation. */
  returnTypeNode: SgNode | null;
  /** Whether `@property` is stacked under it. */
  property: boolean;
  modelNode: SgNode;
}

function decoratedIn(node: SgNode): { statement: SgNode; fn: SgNode; decorators: SgNode[]; owner: SgNode }[] {
  return findModels(node).flatMap((model) =>
    namedChildren(model.node.field("body"))
      .filter((s) => s.is("decorated_definition") && s.field("definition")?.is("function_definition"))
      .map((s) => ({ statement: s, fn: s.field("definition") as SgNode, decorators: s.children().filter((c) => c.is("decorator")), owner: model.node })),
  );
}

/** Every `@field_serializer` and `@model_serializer` under `node`. */
export function findSerializers(node: SgNode): Serializer[] {
  const out: Serializer[] = [];
  for (const { statement, fn, decorators, owner } of decoratedIn(node)) {
    for (const decorator of decorators) {
      const expr = decoratorExpression(decorator);
      const call = expr?.is("call") ? expr : null;
      const api = expr ? apiNamed(call ? call.field("function") : expr, ["field_serializer", "model_serializer"]) : null;
      if (!expr || !api) continue;
      const modeNode = keywordOf(call, "mode");
      const mode = modeNode ? stringValue(modeNode) : "plain";
      const whenNode = keywordOf(call, "when_used");
      out.push({
        node: statement,
        kind: api === "field_serializer" ? "field" : "model",
        functionNode: fn,
        name: fn.field("name")?.text() ?? "",
        decoratorNode: expr,
        fields: api === "field_serializer" ? positionalOf(call).map(stringValue).filter((f): f is string => f !== null) : [],
        mode: mode === "plain" || mode === "wrap" ? mode : null,
        whenUsed: whenNode ? stringValue(whenNode) : "always",
        modelNode: owner,
      });
    }
  }
  return out;
}

/** Every `@computed_field` under `node`. */
export function findComputedFields(node: SgNode): ComputedField[] {
  const out: ComputedField[] = [];
  for (const { statement, fn, decorators, owner } of decoratedIn(node)) {
    const decorator = decorators.find((d) => {
      const expr = decoratorExpression(d);
      return expr && apiNamed(expr.is("call") ? expr.field("function") : expr, ["computed_field"]);
    });
    if (!decorator) continue;
    out.push({
      node: statement,
      name: fn.field("name")?.text() ?? "",
      functionNode: fn,
      decoratorNode: decoratorExpression(decorator) as SgNode,
      returnTypeNode: fn.field("return_type"),
      property: decorators.some((d) => /^@\s*(?:functools\.)?(?:cached_)?property\b/.test(d.text())),
      modelNode: owner,
    });
  }
  return out;
}

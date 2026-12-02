// Pydantic dataclasses: `@pydantic.dataclasses.dataclass` and
// `from pydantic.dataclasses import dataclass`.

import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import { decoratorExpression, decoratorsOf, keywordOf } from "./syntax.ts";

export interface Dataclass {
  /** The `class_definition`. */
  node: SgNode;
  nameNode: SgNode;
  name: string;
  /** The `dataclass` or `dataclass(...)` decorator expression. */
  decoratorNode: SgNode;
  /** `config=` passed to the decorator. */
  configNode: SgNode | null;
}

/** Every class under `node` decorated with Pydantic's `dataclass`. */
export function findDataclasses(node: SgNode): Dataclass[] {
  const classes = node.is("class_definition") ? [node] : node.findAll({ rule: { kind: "class_definition" } });
  const out: Dataclass[] = [];
  for (const cls of classes) {
    for (const decorator of decoratorsOf(cls)) {
      const expr = decoratorExpression(decorator);
      const callee = expr?.is("call") ? expr.field("function") : expr;
      const api = apiOf(callee);
      if (!expr || !api || api.name !== "dataclass" || !api.module.endsWith("dataclasses")) continue;
      const nameNode = cls.field("name");
      if (!nameNode) continue;
      out.push({ node: cls, nameNode, name: nameNode.text(), decoratorNode: expr, configNode: expr.is("call") ? keywordOf(expr, "config") : null });
    }
  }
  return out;
}

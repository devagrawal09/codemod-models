// `@validator` and `@root_validator` on models and Pydantic dataclasses,
// including reused validators (`check = validator("a", allow_reuse=True)(fn)`).

import type { SgNode } from "codemod/ast-grep";

import { apiNamed } from "./bindings.ts";
import { findModels } from "./models.ts";
import { findDataclasses } from "./dataclasses.ts";
import {
  argumentsOf,
  assignmentOf,
  boolValue,
  decoratorExpression,
  keywordOf,
  namedChildren,
  parameterNames,
  positionalOf,
  stringValue,
} from "./syntax.ts";

export interface Validator {
  /** The `decorated_definition`, or the class-body statement of a reused validator. */
  node: SgNode;
  /** `field` for `@validator`, `root` for `@root_validator`. */
  kind: "field" | "root";
  /** The function; for a reused validator, the expression passed in (`(fn)`). */
  functionNode: SgNode;
  /** The function's name, or the class attribute a reused validator is assigned to. */
  name: string;
  /** The `validator(...)` call or bare `root_validator` expression. */
  decoratorNode: SgNode;
  /** The other decorators on the function (`@classmethod`), outermost first. */
  otherDecoratorNodes: SgNode[];
  /** The field names a field validator lists (`"*"` for every field). Empty for root validators. */
  fields: string[];
  /** `pre=True`. */
  pre: boolean;
  /** `always=True`. */
  always: boolean;
  /** `each_item=True`. */
  eachItem: boolean;
  /** `check_fields` (default true). */
  checkFields: boolean;
  /** `allow_reuse=True`. */
  allowReuse: boolean;
  /** `skip_on_failure=True` (root validators). */
  skipOnFailure: boolean;
  /** The function's parameter names (`cls`, `v`, `values`, `config`, `field`, `**kwargs`); empty for a reused validator. */
  parameters: string[];
  /** Whether a keyword the reader doesn't know is passed, or an argument isn't literal. */
  dynamic: boolean;
  /** The model or dataclass. */
  modelNode: SgNode;
}

const KNOWN = new Set(["pre", "always", "each_item", "check_fields", "allow_reuse", "skip_on_failure", "whole"]);

/** Every validator on every model and Pydantic dataclass under `node`, in source order. */
export function findValidators(node: SgNode): Validator[] {
  const owners = [...findModels(node).map((m) => m.node), ...findDataclasses(node).map((d) => d.node)];
  const seen = new Set<number>();
  const out: Validator[] = [];
  for (const owner of owners) {
    if (seen.has(owner.range().start.index)) continue;
    seen.add(owner.range().start.index);
    for (const statement of namedChildren(owner.field("body"))) {
      const record = statement.is("decorated_definition") ? decorated(statement, owner) : reused(statement, owner);
      if (record) out.push(record);
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function decorated(statement: SgNode, owner: SgNode): Validator | null {
  const fn = statement.field("definition");
  if (!fn?.is("function_definition")) return null;
  const decorators = statement.children().filter((c) => c.is("decorator"));
  for (const decorator of decorators) {
    const expr = decoratorExpression(decorator);
    if (!expr) continue;
    const callee = expr.is("call") ? expr.field("function") : expr;
    const api = apiNamed(callee, ["validator", "root_validator"]);
    if (!api) continue;
    return record(statement, api === "validator" ? "field" : "root", fn, fn.field("name")?.text() ?? "", expr,
      decorators.filter((d) => d !== decorator && d.range().start.index !== decorator.range().start.index), parameterNames(fn), owner);
  }
  return null;
}

function reused(statement: SgNode, owner: SgNode): Validator | null {
  const assignment = assignmentOf(statement);
  const value = assignment?.field("right");
  if (!assignment || !value?.is("call")) return null;
  const inner = value.field("function");
  if (!inner?.is("call")) return null;
  const api = apiNamed(inner.field("function"), ["validator", "root_validator"]);
  if (!api) return null;
  const fn = positionalOf(value)[0] ?? value;
  return record(statement, api === "validator" ? "field" : "root", fn, assignment.field("left")?.text() ?? "", inner, [], [], owner);
}

function record(
  node: SgNode,
  kind: "field" | "root",
  functionNode: SgNode,
  name: string,
  decoratorNode: SgNode,
  otherDecoratorNodes: SgNode[],
  parameters: string[],
  modelNode: SgNode,
): Validator {
  const call = decoratorNode.is("call") ? decoratorNode : null;
  const flag = (key: string, fallback: boolean) => {
    const value = keywordOf(call, key);
    return value ? boolValue(value) ?? fallback : fallback;
  };
  const args = argumentsOf(call);
  const fields = kind === "field" ? positionalOf(call).map((f) => stringValue(f)).filter((f): f is string => f !== null) : [];
  const dynamic =
    args.some((a) => (a.name ? !KNOWN.has(a.name) || boolValue(a.valueNode) === null : stringValue(a.valueNode) === null)) ||
    (kind === "root" && args.some((a) => a.name === null));
  return {
    node,
    kind,
    functionNode,
    name,
    decoratorNode,
    otherDecoratorNodes,
    fields,
    pre: flag("pre", false),
    always: flag("always", false),
    eachItem: flag("each_item", false),
    checkFields: flag("check_fields", true),
    allowReuse: flag("allow_reuse", false),
    skipOnFailure: flag("skip_on_failure", false),
    parameters,
    dynamic,
    modelNode,
  };
}

// Validators on models and Pydantic dataclasses: `@field_validator`,
// `@model_validator`, the deprecated `@validator` and `@root_validator`
// (with reuse through assignment), and validators in `Annotated` metadata
// (`AfterValidator`, `BeforeValidator`, `WrapValidator`, `PlainValidator`).

import type { SgNode } from "codemod/ast-grep";

import { apiNamed } from "./bindings.ts";
import { findDataclasses } from "./dataclasses.ts";
import { annotatedMetadata, findModels } from "./models.ts";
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

export type ValidatorApi = "field_validator" | "model_validator" | "validator" | "root_validator";
export type ValidatorMode = "before" | "after" | "wrap" | "plain";

export interface Validator {
  /** The `decorated_definition`, or the class-body statement of a reused validator. */
  node: SgNode;
  /** `field` for field validators, `model` for model (root) validators. */
  kind: "field" | "model";
  /** The decorator used. */
  api: ValidatorApi;
  /** `validator` and `root_validator` are deprecated in Pydantic 2. */
  deprecated: boolean;
  /** The function; for a reused validator, the expression passed in (`(fn)`). */
  functionNode: SgNode;
  /** The function's name, or the class attribute a reused validator is assigned to. */
  name: string;
  /** The decorator's call (`field_validator("a")`) or bare expression (`root_validator`). */
  decoratorNode: SgNode;
  /** The other decorators on the function (`@classmethod`), outermost first. */
  otherDecoratorNodes: SgNode[];
  /** Whether `@classmethod` is among them. */
  classmethod: boolean;
  /** The field names a field validator lists (`"*"` for every field). */
  fields: string[];
  /**
   * When it runs: `mode=` for the new decorators (field validators default
   * to `after`), `before` for `pre=True` on the deprecated ones, else
   * `after`. Null when `mode=` isn't a literal.
   */
  mode: ValidatorMode | null;
  /** `check_fields` (default true). */
  checkFields: boolean;
  /** Deprecated `validator(always=True)`. */
  always: boolean;
  /** Deprecated `validator(each_item=True)`. */
  eachItem: boolean;
  /** Deprecated `root_validator(skip_on_failure=True)`. */
  skipOnFailure: boolean;
  /** Deprecated `allow_reuse=True`. */
  allowReuse: boolean;
  /** The function's parameter names; empty for a reused validator. */
  parameters: string[];
  /** Whether a keyword the reader doesn't know is passed, or an argument isn't literal. */
  dynamic: boolean;
  /** The model or dataclass. */
  modelNode: SgNode;
}

const APIS: ValidatorApi[] = ["field_validator", "model_validator", "validator", "root_validator"];
const KNOWN = new Set(["mode", "check_fields", "json_schema_input_type", "pre", "always", "each_item", "allow_reuse", "skip_on_failure", "whole"]);
const MODES = new Set(["before", "after", "wrap", "plain"]);

/** Every decorated validator on every model and Pydantic dataclass under `node`, in source order. */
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
    const api = apiNamed(expr.is("call") ? expr.field("function") : expr, APIS) as ValidatorApi | null;
    if (!api) continue;
    const others = decorators.filter((d) => d.range().start.index !== decorator.range().start.index);
    return record(statement, api, fn, fn.field("name")?.text() ?? "", expr, others, parameterNames(fn), owner);
  }
  return null;
}

function reused(statement: SgNode, owner: SgNode): Validator | null {
  const assignment = assignmentOf(statement);
  const value = assignment?.field("right");
  if (!assignment || !value?.is("call")) return null;
  const inner = value.field("function");
  if (!inner?.is("call")) return null;
  const api = apiNamed(inner.field("function"), APIS) as ValidatorApi | null;
  if (!api) return null;
  const fn = positionalOf(value)[0] ?? value;
  return record(statement, api, fn, assignment.field("left")?.text() ?? "", inner, [], [], owner);
}

function record(
  node: SgNode,
  api: ValidatorApi,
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
  const kind = api === "field_validator" || api === "validator" ? "field" : "model";
  const deprecated = api === "validator" || api === "root_validator";
  let mode: ValidatorMode | null;
  if (deprecated) {
    mode = flag("pre", false) ? "before" : "after";
  } else {
    const written = keywordOf(call, "mode");
    const value = written ? stringValue(written) : "after";
    mode = value && MODES.has(value) ? (value as ValidatorMode) : null;
  }
  const args = argumentsOf(call);
  const fields = kind === "field" ? positionalOf(call).map((f) => stringValue(f)).filter((f): f is string => f !== null) : [];
  const dynamic =
    args.some((a) => (a.name ? !KNOWN.has(a.name) || (a.name !== "mode" && a.name !== "json_schema_input_type" && boolValue(a.valueNode) === null) : stringValue(a.valueNode) === null)) ||
    (kind === "model" && args.some((a) => a.name === null)) ||
    mode === null;
  return {
    node,
    kind,
    api,
    deprecated,
    functionNode,
    name,
    decoratorNode,
    otherDecoratorNodes,
    classmethod: otherDecoratorNodes.some((d) => /^@\s*classmethod\b/.test(d.text())),
    fields,
    mode,
    checkFields: flag("check_fields", true),
    always: flag("always", false),
    eachItem: flag("each_item", false),
    skipOnFailure: flag("skip_on_failure", false),
    allowReuse: flag("allow_reuse", false),
    parameters,
    dynamic,
    modelNode,
  };
}

export interface AnnotatedValidator {
  /** The `AfterValidator(fn)` call. */
  node: SgNode;
  mode: ValidatorMode;
  /** The function passed in. */
  functionNode: SgNode | null;
  /** The `Annotated[...]` it sits in. */
  annotationNode: SgNode;
}

const ANNOTATED: Record<string, ValidatorMode> = { AfterValidator: "after", BeforeValidator: "before", WrapValidator: "wrap", PlainValidator: "plain" };

/** `AfterValidator(fn)` and its siblings in `Annotated[...]` metadata anywhere under `node`. */
export function findAnnotatedValidators(node: SgNode): AnnotatedValidator[] {
  const out: AnnotatedValidator[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const api = apiNamed(call.field("function"), Object.keys(ANNOTATED));
    if (!api) continue;
    const annotation = call.ancestors().find((a) => (a.is("generic_type") || a.is("subscript")) && annotatedMetadata(a).some((m) => m.range().start.index === call.range().start.index));
    if (!annotation) continue;
    out.push({ node: call, mode: ANNOTATED[api], functionNode: positionalOf(call)[0] ?? keywordOf(call, "func"), annotationNode: annotation });
  }
  return out;
}

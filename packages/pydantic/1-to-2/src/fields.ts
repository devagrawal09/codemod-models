// Fields and validators whose meaning changed in Pydantic 2.

import type { SgNode } from "codemod/ast-grep";
import { code, remove, replace } from "codemod/ast-edit";

import { appendItem, manual, need, strip, type Context } from "./shared.ts";

/** Annotations Pydantic 1 inferred for an un-annotated field from its literal default. */
const LITERAL_TYPES: Record<string, string> = { integer: "int", float: "float", string: "str", true: "bool", false: "bool" };

/**
 * - An `Optional[X]` or `Any` field with no default was optional with
 *   `None` in Pydantic 1 and is required in Pydantic 2: it gets `= None`
 *   (or `Field(None, ...)`).
 * - An un-annotated field (`x = 5`) is an error in Pydantic 2: a literal
 *   default gets the annotation Pydantic 1 inferred (`x: int = 5`).
 * - `@validator(..., always=True)` runs on defaults through the field's
 *   `validate_default=True` in Pydantic 2.
 * - A post `@root_validator` without `skip_on_failure=True` is an error in
 *   Pydantic 2: it gets `skip_on_failure=True`, as the migration guide
 *   says, and then moves to `@model_validator(mode="after")`.
 * - `__root__` models and `each_item=True` are left for a person.
 */
export function fields(context: Context): void {
  const { findFields, findValidators, argumentsOf } = context.model;
  const validateDefault = new Map<string, Set<string>>();

  for (const v of findValidators(context.root)) {
    if (v.kind === "root") {
      if (!v.pre && !v.skipOnFailure && !v.dynamic) {
        const call = v.decoratorNode.is("call") ? v.decoratorNode : null;
        context.edits.push(call ? appendItem(call.field("arguments") as SgNode, "skip_on_failure=True") : replace(v.decoratorNode, `${v.decoratorNode.text()}(skip_on_failure=True)`));
      }
      continue;
    }
    if (v.eachItem) manual(context, v.decoratorNode, "validator(each_item=True)", "Pydantic 2 validators have no each_item; validate the items with an Annotated validator on the item type");
    if (!v.always) continue;
    const always = argumentsOf(v.decoratorNode).find((a) => a.name === "always");
    const own = new Set(findFields(v.modelNode).map((f) => f.name));
    if (!always || v.fields.includes("*") || v.fields.some((f) => !own.has(f))) {
      manual(context, v.decoratorNode, "validator(always=True)", "Pydantic 2 runs a validator on a default only with Field(validate_default=True) on each field; add it where the field is declared");
      continue;
    }
    context.edits.push(remove(always.node));
    const key = String(v.modelNode.range().start.index);
    if (!validateDefault.has(key)) validateDefault.set(key, new Set());
    for (const f of v.fields) validateDefault.get(key)?.add(f);
  }

  for (const field of findFields(context.root)) {
    if (field.name === "__root__") {
      manual(context, field.node, "__root__", "Pydantic 2 has RootModel: `class X(RootModel[T])`, with `.root` in place of `.__root__`");
      continue;
    }
    const assignment = field.assignmentNode;
    if (!field.annotated) {
      const type = field.valueNode ? LITERAL_TYPES[strip(field.valueNode)?.kind() as string] : undefined;
      if (type) context.edits.push(replace(field.nameNode, `${field.name}: ${type}`));
      else manual(context, field.node, "un-annotated field", "Pydantic 2 needs an annotation on every field (or ClassVar for a class attribute)");
      continue;
    }
    const implicitNone = !field.required && !field.defaultNode && !field.defaultFactoryNode && !isEllipsis(field.valueNode) && !(field.fieldCallNode && firstIsEllipsis(context, field.fieldCallNode));
    const validate = validateDefault.get(String(field.modelNode.range().start.index))?.has(field.name) ?? false;
    if (!implicitNone && !validate) continue;
    // A required field always has a value, so `always=True` changes nothing on it.
    if (validate && field.required && !implicitNone) continue;
    const call = field.fieldCallNode;
    if (call) {
      const added = [implicitNone ? "default=None" : null, validate ? "validate_default=True" : null].filter(Boolean).join(", ");
      context.edits.push(appendItem(call.field("arguments") as SgNode, added));
    } else if (!field.valueNode) {
      const value = validate ? `${need(context, "pydantic", "Field")}(None, validate_default=True)` : "None";
      context.edits.push(replace(assignment, code`${field.nameNode}: ${field.annotationNode} = ${value}`));
    } else {
      context.edits.push(replace(field.valueNode, code`${need(context, "pydantic", "Field")}(${field.valueNode}, validate_default=True)`));
    }
  }
}

function isEllipsis(node: SgNode | null): boolean {
  return strip(node)?.is("ellipsis") ?? false;
}

function firstIsEllipsis(context: Context, call: SgNode): boolean {
  const first = context.model.argumentsOf(call).find((a) => a.name === null || a.name === "default");
  return !!first && isEllipsis(first.valueNode);
}

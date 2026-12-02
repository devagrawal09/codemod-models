// Constrained types: keywords Pydantic 2 renamed, the Constrained* classes
// it removed, and patterns its regex engine can't run.

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";

import { manual, type Context } from "./shared.ts";

const RENAMED: Record<string, string> = { regex: "pattern", min_items: "min_length", max_items: "max_length" };

/** Lookaround and backreferences: Rust's regex crate, which Pydantic 2 uses, has neither. */
const UNSUPPORTED_PATTERN = /\(\?<?[=!]|\\[1-9]|\(\?P=/;

/**
 * `constr(regex=)` → `pattern=`, `conlist(min_items=, max_items=)` →
 * `min_length=`/`max_length=` (Pydantic 2 throws on the old names).
 * `unique_items=`, the Constrained* classes and patterns with lookaround or
 * backreferences (which Pydantic 2 rejects when the model is defined) are
 * left for a person.
 */
export function constrainedTypes(context: Context): void {
  const { findConstrainedTypes, findCalls, argumentsOf, staticValue } = context.model;
  for (const type of findConstrainedTypes(context.root)) {
    if (type.kind === "class") {
      manual(context, type.node, type.factory, `Pydantic 2 removed ${type.factory}; use Annotated[T, Field(...)] or a con*() call with the same constraints`);
      continue;
    }
    for (const constraint of type.constraints) {
      const renamed = RENAMED[constraint.name];
      if (renamed) context.edits.push(replace(constraint.node.field("name") as SgNode, renamed));
      if (constraint.name === "unique_items") manual(context, constraint.node, `${type.factory}(unique_items)`, "Pydantic 2 removed unique_items; use a set type or a validator");
    }
  }
  for (const call of findCalls(context.root, ["constr", "Field"])) {
    for (const arg of argumentsOf(call.node)) {
      if (arg.name !== "regex" && arg.name !== "pattern") continue;
      const pattern = staticValue(arg.valueNode);
      if (typeof pattern === "string" && UNSUPPORTED_PATTERN.test(pattern)) {
        manual(context, arg.node, `${call.name}(${arg.name})`, "Pydantic 2 checks patterns with Rust's regex, which has no lookaround or backreferences, so this one fails when the model is defined; rewrite it, or set regex_engine=\"python-re\" in the model's config");
      }
    }
  }
}

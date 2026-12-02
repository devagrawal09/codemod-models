// Model methods whose Pydantic 1 keywords Pydantic 2 never took.

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";

import { manual, type Context } from "./shared.ts";

/**
 * `.dict(skip_defaults=)` and `.json(skip_defaults=)`: Pydantic 1's old name
 * for `exclude_unset=`, which Pydantic 2 doesn't take. Renamed on receivers
 * the model shows to be models, so the Pydantic 2 model can then move the
 * call to `model_dump()`.
 */
export function modelMethods(context: Context): void {
  const { findModelCalls, argumentsOf } = context.model;
  for (const call of findModelCalls(context.root)) {
    if (!call.called || (call.method !== "dict" && call.method !== "json")) continue;
    const args = argumentsOf(call.node);
    const skip = args.find((a) => a.name === "skip_defaults");
    if (!skip) continue;
    if (args.some((a) => a.name === "exclude_unset")) {
      manual(context, skip.node, `.${call.method}(skip_defaults)`, "both skip_defaults= and exclude_unset= are passed; keep exclude_unset=");
      continue;
    }
    context.edits.push(replace(skip.node.field("name") as SgNode, "exclude_unset"));
  }
}

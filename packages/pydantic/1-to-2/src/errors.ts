// Pydantic 2 builds a ValidationError only from error details
// (`ValidationError.from_exception_data`), and ErrorWrapper is gone.

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";

import { manual, namedChildren, need, sameNode, strip, type Context } from "./shared.ts";

/**
 * `ValidationError([ErrorWrapper(exc, loc="x"), ...], model=M)` becomes
 * `ValidationError.from_exception_data(M.__name__, [{"type":
 * PydanticCustomError("value_error", str(exc)), "loc": ("x",), "input":
 * None}, ...])`: the same message, location and title. Wrappers built
 * anywhere else, and non-literal locations, are left for a person.
 */
export function errorWrappers(context: Context): void {
  const uses = context.model.findErrorUses(context.root);
  const wrappers = uses.filter((u) => u.kind === "wrapper");
  const handled: SgNode[] = [];
  for (const use of uses) {
    if (use.kind !== "construct") continue;
    const list = strip(use.valueNode);
    const items = list?.is("list") ? namedChildren(list) : null;
    const itemWrappers = items?.map((item) => wrappers.find((w) => sameNode(w.node, strip(item)))) ?? null;
    if (!items || !itemWrappers || itemWrappers.some((w) => !w)) {
      manual(context, use.node, "ValidationError()", "Pydantic 2 can't construct a ValidationError from a list of errors; build it with ValidationError.from_exception_data(title, [error details])");
      continue;
    }
    if (!use.targetNode) {
      manual(context, use.node, "ValidationError()", "no model= is given, which Pydantic 2's ValidationError.from_exception_data needs as its title");
      continue;
    }
    const details: string[] = [];
    for (const wrapper of itemWrappers as NonNullable<(typeof itemWrappers)[number]>[]) {
      const loc = locTuple(wrapper.targetNode);
      if (!wrapper.valueNode || loc === null) {
        details.length = 0;
        break;
      }
      details.push(`{"type": $ERROR("value_error", str(${wrapper.valueNode.text()})), "loc": ${loc}, "input": None}`);
    }
    if (!details.length) {
      manual(context, use.node, "ErrorWrapper", "the error location isn't a string, tuple or list literal; build the error with ValidationError.from_exception_data");
      continue;
    }
    const callee = use.node.field("function")?.text() ?? "ValidationError";
    const error = need(context, "pydantic_core", "PydanticCustomError");
    const model = strip(use.targetNode)?.text();
    const items$ = details.map((d) => `        ${d.replace("$ERROR", error)},`).join("\n");
    context.edits.push(replace(use.node, `${callee}.from_exception_data(\n    ${model}.__name__,\n    [\n${items$}\n    ],\n)`));
    handled.push(...itemWrappers.map((w) => w?.node as SgNode));
  }
  const left = wrappers.filter((w) => !handled.some((h) => sameNode(h, w.node)));
  for (const wrapper of left) {
    if (uses.some((u) => u.kind === "construct" && wrapper.node.ancestors().some((a) => sameNode(a, u.node)))) continue;
    manual(context, wrapper.node, "ErrorWrapper", "Pydantic 2 has no ErrorWrapper; pass error details to ValidationError.from_exception_data");
  }
  if (!left.length && wrappers.length) context.dropped.add("ErrorWrapper");
}

/** `"x"` → `("x",)`, `("a", 0)` as is, `["a", 0]` → `("a", 0)`; null for anything else. */
function locTuple(node: SgNode | null): string | null {
  const loc = strip(node);
  if (!loc) return null;
  if (loc.is("string") && !loc.text().startsWith("f")) return `(${loc.text()},)`;
  if (loc.is("tuple")) return loc.text();
  if (loc.is("list")) {
    const items = namedChildren(loc).map((i) => i.text());
    return `(${items.join(", ")}${items.length === 1 ? "," : ""})`;
  }
  return null;
}

import type { SgNode } from "codemod/ast-grep";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { empty, note, type Migration } from "./syntax.ts";

/**
 * Reports `safe()` results read through `isDefined` or the third tuple
 * element: oRPC 2 puts `definedError` (the error or null) there instead.
 */
export function reportSafeResults(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    if (model.apiOf(call.field("function"))?.name !== "safe") continue;
    let holder = call.parent();
    if (holder?.kind() === "await_expression") holder = holder.parent();
    if (holder?.kind() !== "variable_declarator") continue;
    const pattern = holder.field("name");
    const elements = pattern?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
    const third = pattern?.kind() === "array_pattern" && elements.length >= 3;
    const named = pattern?.kind() === "object_pattern" && elements.some((e) => e.text() === "isDefined" || e.text().startsWith("isDefined:"));
    if (third || named) out.manual.push(note(pattern!, "safe()'s third element is definedError in oRPC 2 (the error when it is a defined one, else null), not the isDefined boolean"));
  }
  return out;
}

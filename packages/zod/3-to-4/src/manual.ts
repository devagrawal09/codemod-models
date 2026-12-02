import type { SgNode } from "codemod/ast-grep";
import { zod as zod3 } from "@codemod-models/zod-3";

import { errorParams, issueCodes } from "./errors.ts";
import { schemas } from "./schemas.ts";
import type { ManualStep } from "./shared.ts";
import { types } from "./types.ts";

/**
 * Every Zod 3 use under `node` that the migrate helpers leave, with why and
 * what to do: error maps and refine params they can't read, `.ip()`/`.cidr()`
 * not called on `z.string()` directly, `.deepPartial()`, `ctx.path`, removed
 * issue codes and types, `z.function()` used as a schema, and reads of a
 * schema's internal `_def`.
 */
export function findManualSteps(node: SgNode): ManualStep[] {
  const manual: ManualStep[] = [];
  errorParams(node, manual);
  issueCodes(node, manual);
  schemas(node, {}, manual);
  types(node, manual);
  const { isSchema } = zod3({ checkVersion: false });
  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    if (member.field("property")?.text() === "_def" && isSchema(member.field("object"))) {
      manual.push({ node: member, api: "._def", reason: "Zod 4 keeps a schema's internals in ._zod.def, in another shape" });
    }
  }
  return manual.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

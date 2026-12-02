import type { SgNode } from "codemod/ast-grep";
import { remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { zod as zod3 } from "@codemod-models/zod-3";

import { unquote, type ManualStep } from "./shared.ts";

/** Zod 3 type exports renamed in Zod 4. */
export const RENAMED_TYPES: Record<string, string> = {
  ZodTypeAny: "ZodType",
  TypeOf: "infer",
  SafeParseReturnType: "ZodSafeParseResult",
  SafeParseSuccess: "ZodSafeParseSuccess",
  SafeParseError: "ZodSafeParseError",
};

/** Zod 3 types with no direct Zod 4 counterpart. */
export const REMOVED_TYPES = ["ZodEffects", "ZodTypeDef", "ZodFirstPartyTypeKind", "ZodBranded", "ZodPipeline", "ZodErrorMap", "RefinementCtx"];

/**
 * Types Zod 4 renames or reshapes: `ZodTypeAny` → `ZodType`, `z.TypeOf` →
 * `z.infer`, `SafeParseReturnType` → `ZodSafeParseResult` (and its success
 * and error halves), and `ZodType<Output, Def, Input>` / `ZodSchema<...>`
 * drop the `Def` argument Zod 4 no longer has. Named imports of a renamed
 * type are renamed too (or dropped when the file already imports the new
 * name). Types with no counterpart are listed by `findManualSteps`.
 */
export function migrateTypes(node: SgNode): CommitChange[] {
  return types(node, []);
}

export function types(node: SgNode, manual: ManualStep[]): CommitChange[] {
  const { findTypeReferences } = zod3({ checkVersion: false });
  const edits: CommitChange[] = [];
  for (const ref of findTypeReferences(node)) {
    const written = ref.nameNode.text();
    const last = written.split(".").pop()!;
    const target = RENAMED_TYPES[ref.name];
    if (REMOVED_TYPES.includes(ref.name)) {
      manual.push({ node: ref.node, api: ref.name, reason: "Zod 4 has no such type; use z.ZodType<Output, Input> or the schema's own type" });
    } else if (ref.name === "TypeOf" && !written.includes(".")) {
      manual.push({ node: ref.node, api: "TypeOf", reason: "import infer's type through the namespace: z.infer<typeof Schema>" });
    } else if (ref.name === "ZodObject" && ref.typeArgumentNodes.length > 1) {
      manual.push({ node: ref.node, api: "ZodObject<Shape, ...>", reason: "Zod 4's ZodObject takes a config object after the shape; keep the shape argument only or use z.infer" });
    } else if (target && last === ref.name) {
      edits.push(replace(ref.nameNode, written.slice(0, written.length - last.length) + target));
    } else if ((ref.name === "ZodType" || ref.name === "ZodSchema") && ref.typeArgumentNodes.length >= 2) {
      edits.push(remove(ref.typeArgumentNodes[1]!));
    }
  }
  edits.push(...importEdits(node));
  return edits;
}

function importEdits(node: SgNode): CommitChange[] {
  const edits: CommitChange[] = [];
  for (const statement of node.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (!source || !["zod", "zod/v3"].includes(unquote(source.text()))) continue;
    const specifiers = statement.findAll({ rule: { kind: "import_specifier" } });
    const imported = new Set(specifiers.map((s) => s.field("name")?.text()));
    for (const specifier of specifiers) {
      const nameNode = specifier.field("name")!;
      const target = RENAMED_TYPES[nameNode.text()];
      if (!target || target === "infer") continue;
      if (imported.has(target) && !specifier.field("alias")) edits.push(remove(specifier));
      else edits.push(replace(nameNode, target));
    }
  }
  return edits;
}

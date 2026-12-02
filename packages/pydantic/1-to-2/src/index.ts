import type { Edit, SgNode } from "codemod/ast-grep";
import { pydantic as pydantic1 } from "@codemod-models/pydantic-1";

import { errorWrappers } from "./errors.ts";
import { fields } from "./fields.ts";
import { imports } from "./imports.ts";
import { modelMethods } from "./methods.ts";
import { newContext, type ManualStep } from "./shared.ts";
import { constrainedTypes } from "./types.ts";

export { ERROR_CLASSES, MOVED, targetOf } from "./imports.ts";
export { bumpManifest, type Bump } from "./manifests.ts";
export type { ManualStep } from "./shared.ts";

export interface Migration {
  /** Edits for `commitChanges()` or `root.commitEdits()`. */
  edits: Edit[];
  /** What is left for a person, in source order. */
  manual: ManualStep[];
  /** Whether the file uses BaseSettings, so its project needs pydantic-settings. */
  settings: boolean;
}

/**
 * Pydantic 1 → 2 for one file's root: moved and removed imports,
 * ErrorWrapper, implicit `None` defaults, un-annotated fields, `always=`
 * and post root validators, constrained-type keywords, `skip_defaults=`. It reads Pydantic 1
 * wherever it is imported from (`pydantic.v1` stays), so run it before the
 * manifests move to Pydantic 2. What Pydantic 2 only deprecates is left for
 * the Pydantic 2 model's `replaceDeprecated`.
 */
export function migrate(root: SgNode): Migration {
  const context = newContext(root, pydantic1({ checkVersion: false }));
  errorWrappers(context);
  fields(context);
  constrainedTypes(context);
  modelMethods(context);
  imports(context);
  const manual = context.manual.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
  return { edits: context.edits, manual, settings: context.settings };
}

/** `migrate(root).edits`. */
export function migrateFile(root: SgNode): Edit[] {
  return migrate(root).edits;
}

/** `migrate(root).manual`. */
export function findManualSteps(root: SgNode): ManualStep[] {
  return migrate(root).manual;
}

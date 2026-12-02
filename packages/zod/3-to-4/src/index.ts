import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";

import { errorParams, issueCodes, migrateErrorMembers } from "./errors.ts";
import { migrateImports, type MigrateImportsOptions } from "./imports.ts";
import { schemas, type MigrateSchemasOptions } from "./schemas.ts";
import { dedupe } from "./shared.ts";
import { types } from "./types.ts";

export { migrateErrorMembers, migrateErrorParams, migrateIssueCodes, REMOVED_CODES, RENAMED_CODES } from "./errors.ts";
export { migrateImports, type MigrateImportsOptions } from "./imports.ts";
export { findManualSteps } from "./manual.ts";
export { migrateSchemas, type MigrateSchemasOptions } from "./schemas.ts";
export type { ManualStep } from "./shared.ts";
export { migrateTypes, REMOVED_TYPES, RENAMED_TYPES } from "./types.ts";

export type MigrateOptions = MigrateImportsOptions & MigrateSchemasOptions;

/**
 * Every migrate helper's edits for `node`, once each: imports, error
 * params, ZodError members, issue codes, schema APIs and types. Commit them
 * together; edits inside code another edit moves land in its new place.
 */
export function migrateFile(node: SgNode, options: MigrateOptions = {}): CommitChange[] {
  return dedupe([
    ...migrateImports(node, { to: options.to }),
    ...errorParams(node, []),
    ...migrateErrorMembers(node),
    ...issueCodes(node, []),
    ...schemas(node, { uuid: options.uuid }, []),
    ...types(node, []),
  ]);
}

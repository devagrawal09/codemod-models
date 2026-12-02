import type { SgNode } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { migrateBuilders } from "./builders.ts";
import { addHandlerErrorStatuses, collectErrorStatuses, stripErrorStatuses } from "./errors.ts";
import { migrateImports } from "./imports.ts";
import { migrateHandlers, migrateLinks, migratePlugins } from "./links.ts";
import { migrateMiddlewareOutput } from "./middleware.ts";
import { migrateOpenAPIGenerator } from "./openapi.ts";
import { migrateQueryUtils } from "./query.ts";
import { reportSafeResults } from "./safe.ts";
import { merge, type Migration } from "./syntax.ts";
import type { NeededPackages } from "./deps.ts";

export type { Migration } from "./syntax.ts";
export type { ErrorStatus, ErrorStatuses } from "./errors.ts";
export type { NeededPackages } from "./deps.ts";
export { migrateImports, MODULE_MOVES, RENAMES, REMOVED } from "./imports.ts";
export { migrateBuilders } from "./builders.ts";
export { migrateMiddlewareOutput } from "./middleware.ts";
export { collectErrorStatuses, readErrorStatuses, mergeErrorStatuses, stripErrorStatuses, addHandlerErrorStatuses, V1_STATUSES, V2_STATUSES } from "./errors.ts";
export { migrateLinks, migratePlugins, migrateHandlers } from "./links.ts";
export { migrateQueryUtils } from "./query.ts";
export { migrateOpenAPIGenerator } from "./openapi.ts";
export { reportSafeResults } from "./safe.ts";
export { migrateDependencies, DEFAULT_RANGE, PACKAGE_MOVES } from "./deps.ts";

export interface MigrateFileOptions {
  /** Codes whose oRPC 1 status oRPC 2's handlers need told (from `collectErrorStatuses` over every file). */
  errorStatuses?: Record<string, number>;
}

/** Every code migration of oRPC 1 → 2 for one file. The edits don't overlap, so one commit applies them. */
export function migrateFile(root: SgNode, options: MigrateFileOptions = {}): Migration {
  const statuses = options.errorStatuses ?? {};
  return merge(
    migrateImports(root),
    migrateBuilders(root),
    migrateMiddlewareOutput(root),
    stripErrorStatuses(root),
    addHandlerErrorStatuses(root, statuses),
    migrateLinks(root),
    migratePlugins(root),
    migrateHandlers(root),
    migrateQueryUtils(root),
    migrateOpenAPIGenerator(root, statuses),
    reportSafeResults(root),
  );
}

export interface ProjectMigration {
  /** Files the migration changed. */
  changed: string[];
  /** What it left for a person, as `file:line message`. */
  manual: string[];
  /** Packages each changed file's package needs now. */
  needed: NeededPackages[];
}

/**
 * Migrates every file given (the oRPC 1 model's `orpcFiles()`), with the
 * error statuses read across all of them, and commits each file's edits.
 * A file whose edits can't be applied is left as it was and reported.
 */
export function migrateProject(roots: readonly SgNode[]): ProjectMigration {
  const { statuses, manual } = collectErrorStatuses(roots);
  const out: ProjectMigration = { changed: [], manual: [...manual], needed: [] };
  for (const root of roots) {
    const file = root.getRoot().relativeFilename();
    let migration: Migration;
    try {
      migration = migrateFile(root, { errorStatuses: statuses });
      if (migration.changes.length) commitChanges(migration.changes);
    } catch (error) {
      out.manual.push(`${file}: not migrated: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    out.manual.push(...migration.manual);
    if (migration.changes.length) out.changed.push(file);
    if (migration.packages.length) out.needed.push({ file, packages: migration.packages });
  }
  return out;
}

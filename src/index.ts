import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, findApiElements, isApi } from "./bindings.ts";
import * as migrate from "./migrate.ts";
import { moduleFor } from "./modules.ts";
import * as read from "./read.ts";
import { detectMajor, type Major } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Change } from "./migrate.ts";
export type {
  Component,
  Context,
  ControlFlow,
  DirectiveUse,
  Effect,
  Lifecycle,
  PropRead,
  Provider,
  State,
  StateKind,
  StateUse,
} from "./read.ts";
export type { Major } from "./version.ts";
export { MOVED_MODULES, REMOVED, RENAMED } from "./modules.ts";

export interface SolidOptions {
  /** Read every file as this major instead of detecting it from the nearest package.json. */
  version?: Major;
}

/**
 * The Solid model. Call it inside a step (a `forEachFile` callback or a
 * function step) and take what you need:
 *
 * ```ts
 * const { findState, usesOfState } = solid();
 * for (const state of findState(root)) { ... }
 * ```
 *
 * Read helpers work on Solid 1.x and 2.0 code alike. `migrate*` helpers turn
 * 1.x code into 2.0 and return changes for `commitChanges()` (or
 * `root.commitEdits()`); they never commit themselves, and throw, naming the
 * file and line, when a rewrite can't be done safely.
 */
export function solid(options: SolidOptions = {}) {
  for (const key of Object.keys(options)) {
    if (key !== "version") throw new Error(`solid(): unknown option \`${key}\``);
  }
  if (options.version !== undefined && options.version !== 1 && options.version !== 2) {
    throw new Error(`solid(): version must be 1 or 2, got ${String(options.version)}`);
  }
  /** The Solid major `node`'s file is written for. */
  const majorOf = (node: SgNode): Major => options.version ?? detectMajor(node);

  return {
    majorOf,
    /** The module Solid's `name` is imported from in `node`'s file: `solid-js/web` or `@solidjs/web`. */
    moduleFor: (node: SgNode, name: string) => moduleFor(name, majorOf(node)),
    /** Make Solid's `name` importable in `node`'s file (fresh local name if taken). */
    ensureSolidImport: (node: SgNode, name: string) => migrate.ensureSolidImport(node, name, majorOf(node)),

    // Read
    apiOf,
    isApi,
    findApiCalls,
    findApiElements,
    findApiUses: read.findApiUses,
    findState: read.findState,
    stateOf: read.stateOf,
    usesOfState: read.usesOfState,
    findEffects: read.findEffects,
    findLifecycle: read.findLifecycle,
    findComponents: read.findComponents,
    componentOf: read.componentOf,
    findPropReads: read.findPropReads,
    findControlFlow: read.findControlFlow,
    findContexts: read.findContexts,
    findProviders: read.findProviders,
    findDirectiveUses: read.findDirectiveUses,
    findClassLists: migrate.findClassLists,

    // Write: Solid 1.x → 2.0
    migrateImports: migrate.migrateImports,
    migrateIndex: migrate.migrateIndex,
    migrateErrorBoundaryFallback: migrate.migrateErrorBoundaryFallback,
    migrateProvider: migrate.migrateProvider,
    migrateClassList: migrate.migrateClassList,
    migrateDirectiveUse: migrate.migrateDirectiveUse,
    migrateEffect: migrate.migrateEffect,
    toTrackedEffect: migrate.toTrackedEffect,
    migrateBatch: migrate.migrateBatch,
    migrateProduce: migrate.migrateProduce,
    migrateStoreSetter: migrate.migrateStoreSetter,
    migrateSplitProps: migrate.migrateSplitProps,
    migrateResource: migrate.migrateResource,

    // Write: either major
    /** Destructured props → `props.x` reads, keeping defaults and rest (in the file's major). */
    migrateDestructuredProps: (component: read.Component) =>
      migrate.migrateDestructuredProps(component, majorOf(component.node)),
  };
}

export default solid;

import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, isApi } from "./bindings.ts";
import * as migrate from "./migrate.ts";
import * as read from "./read.ts";
import { detectMajor, type Major } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Change } from "./migrate.ts";
export type { Middleware, Selector, SelectorResult, State, Store, StoreAccess, Write } from "./read.ts";
export type { Major } from "./version.ts";

export interface ZustandOptions {
  /** Read every file as this major instead of detecting it from package.json. */
  version?: Major;
}

/**
 * The Zustand model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findStores, stateOf } = zustand();
 * for (const store of findStores(root)) stateOf(store).actions; // Map { "increase" => ... }
 * ```
 *
 * Read helpers work on Zustand 4 and 5. `migrate*` helpers turn 4 code into 5
 * and return changes for `commitChanges()`; they never commit, and throw,
 * naming the file and line, when a rewrite can't be done safely
 * (`canMigrateSelector` says so first).
 */
export function zustand(options: ZustandOptions = {}) {
  for (const key of Object.keys(options)) {
    if (key !== "version") throw new Error(`zustand(): unknown option \`${key}\``);
  }
  if (options.version !== undefined && options.version !== 4 && options.version !== 5) {
    throw new Error(`zustand(): version must be 4 or 5, got ${String(options.version)}`);
  }
  /** The Zustand major `node`'s file is written for. */
  const majorOf = (node: SgNode): Major => options.version ?? detectMajor(node);

  return {
    majorOf,

    // Read
    apiOf,
    isApi,
    findApiCalls,
    /** Stores: `create`, `createStore` and `createWithEqualityFn` calls, with their middlewares and creator. */
    findStores: read.findStores,
    storeOf: read.storeOf,
    stateOf: read.stateOf,
    /** Reads through a bound hook, `useStore` or `useStoreWithEqualityFn`, with the keys they read. */
    findSelectors: read.findSelectors,
    findStoreAccess: read.findStoreAccess,
    findWrites: read.findWrites,

    // Write: 4 → 5
    migrateImports: migrate.migrateImports,
    migrateSelector: migrate.migrateSelector,
    canMigrateSelector: (selector: read.Selector) => !migrate.selectorProblem(selector),
    migrateStore: migrate.migrateStore,
    /** What Zustand 5 breaks in the file that no helper rewrites: zustand/context, destroy(), selectors that return new values. */
    findUpgradeProblems: migrate.findUpgradeProblems,
  };
}

export default zustand;

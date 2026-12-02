import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, findApiElements, isApi, SOLID_MODULES } from "./bindings.ts";
import { moduleFor } from "./modules.ts";
import * as read from "./read.ts";
import { versionCheck } from "./version.ts";
import * as write from "./write.ts";

export type { ApiRef } from "./bindings.ts";
export type { Change } from "./write.ts";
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
export type { SolidDeclaration } from "./version.ts";
export { declarationOf } from "./version.ts";

/** The modules this model reads as Solid 1. */
export const MODULES: readonly string[] = [...SOLID_MODULES];

export interface SolidOptions {
  /** Check that each file's package.json declares Solid 1 (default true). */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Solid 1 model. Call it inside a step (a `forEachFile` callback or a
 * function step) and take what you need:
 *
 * ```ts
 * const { findState, usesOfState } = solid();
 * for (const state of findState(root)) { ... }
 * ```
 *
 * The first helper call on a file checks that the nearest package.json that
 * declares `solid-js` is on Solid 1, and throws naming the file and the
 * declared range when it isn't; `solid({ checkVersion: false })` skips the
 * check. Edit helpers return changes for `commitChanges()` (or
 * `root.commitEdits()`); they never commit themselves, and throw, naming the
 * file and line, when a rewrite can't be done safely.
 */
export function solid(options: SolidOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`solid(): unknown option \`${key}\``);
  }
  const check = options.checkVersion === false ? () => {} : versionCheck();
  /** `fn` with the version check on its first argument, a node or a record with one. */
  const checked =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      const first = args[0] as SgNode | { node: SgNode } | null | undefined;
      if (first) check("node" in first ? first.node : first);
      return fn(...args);
    };

  return {
    /** The module Solid's `name` is imported from: `solid-js/web`, `solid-js/store` or `solid-js`. */
    moduleFor,
    /** Make Solid's `name` importable in `node`'s file (fresh local name if taken). */
    ensureSolidImport: checked(write.ensureSolidImport),

    // Read
    apiOf: checked(apiOf),
    isApi: checked(isApi),
    findApiCalls: checked(findApiCalls),
    findApiElements: checked(findApiElements),
    findApiUses: checked(read.findApiUses),
    findState: checked(read.findState),
    stateOf: checked(read.stateOf),
    usesOfState: checked(read.usesOfState),
    findEffects: checked(read.findEffects),
    findLifecycle: checked(read.findLifecycle),
    findComponents: checked(read.findComponents),
    componentOf: checked(read.componentOf),
    findPropReads: checked(read.findPropReads),
    findControlFlow: checked(read.findControlFlow),
    findContexts: checked(read.findContexts),
    findProviders: checked(read.findProviders),
    findDirectiveUses: checked(read.findDirectiveUses),
    findClassLists: checked(read.findClassLists),

    // Write
    /** Destructured props → `props.x` reads, keeping defaults (`mergeProps`) and the rest (`splitProps`). */
    migrateDestructuredProps: checked(write.migrateDestructuredProps),
  };
}

export default solid;

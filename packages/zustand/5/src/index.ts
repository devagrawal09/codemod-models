import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, isApi } from "./bindings.ts";
import * as read from "./read.ts";
import { checkMajor } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Middleware, Selector, SelectorResult, State, Store, StoreAccess, Write } from "./read.ts";
export { MODULE_OF } from "./modules.ts";

export interface ZustandOptions {
  /** Check that each file's package.json declares Zustand 5 before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The Zustand 5 model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findStores, stateOf } = zustand();
 * for (const store of findStores(root)) stateOf(store).actions; // Map { "increase" => ... }
 * ```
 *
 * Recognizes Zustand through its named imports (aliased or namespace too).
 *
 * Each helper throws, naming the file and its declared range, when the file's
 * package.json doesn't declare Zustand 5, unless `checkVersion` is false.
 */
export function zustand(options: ZustandOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`zustand(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  /** `fn`, checking the file of its first argument (a node, or a record's `node`) first. */
  const checked = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A): R => {
    const first = args[0] as SgNode | { node: SgNode } | null | undefined;
    if (check && first) checkMajor("getRoot" in first ? first : first.node);
    return fn(...args);
  };

  return {
    apiOf: checked(apiOf),
    isApi: checked(isApi),
    findApiCalls: checked(findApiCalls),
    /** Stores: `create`, `createStore` and `createWithEqualityFn` (`zustand/traditional`) calls, with their middlewares and creator. */
    findStores: checked(read.findStores),
    /** The store a hook or store name (or its call) refers to, in any workspace file, or null. */
    storeOf: checked(read.storeOf),
    /** A store's initial state: its fields and actions, through `combine` and spread slices. */
    stateOf: checked(read.stateOf),
    /** Reads through a bound hook, `useStore` or `useStoreWithEqualityFn`, with the keys they read, `useShallow` around the selector, and the equality function of a `createWithEqualityFn` hook. */
    findSelectors: checked(read.findSelectors),
    /** `getState`, `setState`, `subscribe` and `getInitialState` calls on a store. */
    findStoreAccess: checked(read.findStoreAccess),
    /** Calls of `set` inside a store's creator, with the keys each writes. */
    findWrites: checked(read.findWrites),
  };
}

export default zustand;

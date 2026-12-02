import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, isApi } from "./bindings.ts";
import * as read from "./read.ts";
import { checkMajor } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Middleware, Selector, SelectorResult, State, Store, StoreAccess, Write } from "./read.ts";
export { DEFAULT_EXPORTS } from "./bindings.ts";

export interface ZustandOptions {
  /** Check that each file's package.json declares Zustand 4 before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The Zustand 4 model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findStores, stateOf } = zustand();
 * for (const store of findStores(root)) stateOf(store).actions; // Map { "increase" => ... }
 * ```
 *
 * Recognizes Zustand through its imports, named, aliased, namespace or default
 * (`import create from "zustand"` reads as `create`).
 *
 * Each helper throws, naming the file and its declared range, when the file's
 * package.json doesn't declare Zustand 4, unless `checkVersion` is false.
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
    /** Stores: `create`, `createStore` and `createWithEqualityFn` calls, with their middlewares and creator. */
    findStores: checked(read.findStores),
    /** The store a hook or store name (or its call) refers to, in any workspace file, or null. */
    storeOf: checked(read.storeOf),
    /** A store's initial state: its fields and actions, through `combine` and spread slices. */
    stateOf: checked(read.stateOf),
    /** Reads through a bound hook, `useStore` or `useStoreWithEqualityFn`, with the keys they read and the equality function passed. */
    findSelectors: checked(read.findSelectors),
    /** `getState`, `setState`, `subscribe`, `getInitialState` and `destroy` calls on a store. */
    findStoreAccess: checked(read.findStoreAccess),
    /** Calls of `set` inside a store's creator, with the keys each writes. */
    findWrites: checked(read.findWrites),
  };
}

export default zustand;

import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import { findMapHelpers, findNamespacedHelpers } from "./helpers.ts";
import { rememberRoot, stringValue } from "./syntax.ts";
import { findInstalls, findModules, findStores, isStore, isStoreReceiver, isUseStore, moduleOf, storeOf, storeOptionsOf, storeTree } from "./stores.ts";
import { findDynamicModules, findStoreUses } from "./uses.ts";
import { findComponentStoreTypes, findInjectionKeys, findUseStores } from "./keys.ts";
import { addComponentStoreType, importFromVuex, replaceStoreConstructor } from "./write.ts";
import { checkVuex4 } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { MapEntry, MapHelper, MapHelperName, NamespacedHelpers } from "./helpers.ts";
export type { Handler, HandlerKind, Install, Module, ModuleRef, Store, StoreOptions } from "./stores.ts";
export type { DynamicModule, StoreApi, StoreUse } from "./uses.ts";
export type { ComponentStoreType, InjectionKey, UseStore } from "./keys.ts";
export type { ComponentStoreTypeOptions } from "./write.ts";
export { sfcOf, scriptRoots, liftEdits, rewriteEdits, blockOf, type Sfc, type ScriptBlock, type Splice } from "./sfc.ts";
export { lift } from "./write.ts";
export { findDirectives, findInterpolations, type Directive, type Interpolation } from "./template.ts";
export { fileOf, lineOf } from "./syntax.ts";

export interface Vuex4Options {
  /** Check that each file's package declares a vuex on 4.x (default `true`). */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Vuex 4 model. Call it inside a step and destructure what you need.
 * It reads stores (`createStore`, `new Store`), their options and modules
 * (across files), installs on an app, `useStore()` and injection keys, map
 * helpers and every use of a store (`this.$store` in scripts and templates,
 * `useStore()` results, imported stores, action contexts, plugins),
 * recognizing Vuex only through its import binding, and writes Vuex 4 code
 * (`createStore`, the `$store` component type). Each helper first checks the file it is
 * given: the nearest package.json that declares `vuex` must be on 4.x,
 * unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findStores, findStoreUses } = vuex();
 * ```
 */
export function vuex(options: Vuex4Options = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`vuex(): unknown option "${key}"`);
  }
  const checked = new Set<string>();
  const checking =
    <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = fileNodeOf(args[0]);
      if (node) {
        if (options.checkVersion !== false) checkVuex4(node, checked);
        rememberRoot(node);
      }
      return helper(...args);
    };

  return {
    /** The Vuex export an expression refers to (`Store` for `Vuex.Store`), or null. */
    apiOf: checking(apiOf),
    /** A string an expression holds, through constants and imports (`LOGIN` from `./actions.type`). */
    stringValue: checking(stringValue),

    findStores: checking(findStores),
    storeOf: checking(storeOf),
    isStore: checking(isStore),
    /** Whether an expression is a store: `this.$store`, `$store`, or a reference to a store. */
    isStoreReceiver: checking(isStoreReceiver),
    findInstalls: checking(findInstalls),
    storeOptionsOf: checking(storeOptionsOf),
    findModules: checking(findModules),
    moduleOf: checking(moduleOf),
    /** Every store module in the project (each store's tree, and registerModule() modules). */
    storeTree: () => storeTree(),

    findStoreUses: checking(findStoreUses),
    findDynamicModules: checking(findDynamicModules),
    findMapHelpers: checking(findMapHelpers),
    findNamespacedHelpers: checking(findNamespacedHelpers),

    findUseStores: checking(findUseStores),
    isUseStore: checking(isUseStore),
    findInjectionKeys: checking(findInjectionKeys),
    findComponentStoreTypes: checking(findComponentStoreTypes),

    /** `new Store(options)` to `createStore(options)`, importing createStore. */
    replaceStoreConstructor: checking(replaceStoreConstructor),
    /** Imports a Vuex export into `node`'s file: `{ name, changes }`. */
    importFromVuex: checking(importFromVuex),
    /** A new declaration file typing `$store` for every component. */
    addComponentStoreType: (path: string, options?: Parameters<typeof addComponentStoreType>[1]) => addComponentStoreType(path, options),
  };
}

function fileNodeOf(argument: unknown): SgNode | null {
  if (isNode(argument)) return argument;
  const node = (argument as { node?: unknown } | null | undefined)?.node;
  return isNode(node) ? node : null;
}

function isNode(value: unknown): value is SgNode {
  return typeof (value as SgNode | null | undefined)?.getRoot === "function";
}

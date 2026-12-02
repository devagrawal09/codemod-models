import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import * as read from "./read.ts";
import { majorOf, TABLES, type Major } from "./versions.ts";
import * as write from "./write.ts";

export type * from "./read.ts";
export type { ApiRef, ReactModule } from "./bindings.ts";
export type { Major } from "./versions.ts";
export type { RenamePropOptions } from "./write.ts";

export interface ReactOptions {
  /** Force a major instead of reading it from the file's package.json. */
  version?: Major;
}

const OPTION_KEYS = ["version"];

/**
 * The React model. Call it inside a step (a `forEachFile` callback or a
 * function step) and destructure what you need. Helpers that depend on the
 * major read it from the nearest package.json that declares `react`, per
 * file, unless `version` forces one.
 *
 * ```ts
 * const { findComponents, propsOf, renameProp } = react();
 * ```
 */
export function react(options: ReactOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`react(): unknown option "${key}"`);
  }
  if (options.version !== undefined && !(options.version in TABLES)) {
    throw new TypeError(`react(): version must be 18 or 19, not ${options.version}`);
  }
  const detected = new Map<string, Major>();
  const versionOf = (node: SgNode): Major => majorOf(node, options.version, detected);
  const tableOf = (node: SgNode) => TABLES[versionOf(node)];

  return {
    /** React's major for `node`'s file. */
    versionOf,
    /** The React export an expression refers to (`useState`, `React.memo`), or null. */
    apiOf,

    // Read
    findComponents: read.findComponents,
    componentOf: read.componentOf,
    isComponent: read.isComponent,
    findCustomHooks: read.findCustomHooks,
    findHookCalls: (node: SgNode) => read.findHookCalls(node, tableOf(node)),
    findState: read.findState,
    findEffects: read.findEffects,
    findMemos: read.findMemos,
    findRefs: read.findRefs,
    findContexts: read.findContexts,
    contextOf: read.contextOf,
    findContextUses: (node: SgNode) => read.findContextUses(node, tableOf(node)),
    propsOf: read.propsOf,
    findElements: read.findElements,
    findAttributes: read.findAttributes,
    declarationOf: read.declarationOf,
    usagesOf: read.usagesOf,

    // Write
    renameProp: write.renameProp,
    removeProp: write.removeProp,
    addAttribute: write.addAttribute,
    renameComponent: write.renameComponent,
    setDependencies: write.setDependencies,
    migrateForwardRef: (component: read.Component) => write.migrateForwardRef(component),
    migrateContextProvider: write.migrateContextProvider,
    migrateUseContext: write.migrateUseContext,
    migrateUseFormState: write.migrateUseFormState,
    migrateRender: write.migrateRender,
    migrateDefaultProps: write.migrateDefaultProps,
    removePropTypes: write.removePropTypes,
    migrateTestUtilsAct: write.migrateTestUtilsAct,
    pruneImports: write.pruneImports,
  };
}

export type React = ReturnType<typeof react>;

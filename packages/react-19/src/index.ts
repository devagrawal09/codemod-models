import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import * as read from "./read.ts";
import { checked, checkMajor } from "./version.ts";
import * as write from "./write.ts";

export type * from "./read.ts";
export type { ApiRef, ReactModule } from "./bindings.ts";
export type { RenamePropOptions } from "./write.ts";

export interface ReactOptions {
  /**
   * Check that each file is on React 19 (default true). Pass false to read or
   * write a file whose package.json declares another version.
   */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The React 19 model. Call it inside a step (a `forEachFile` callback or a
 * function step) and destructure what you need. Each helper checks, the first
 * time it sees a file, that the nearest package.json declaring `react` puts
 * that file on React 19, and throws (naming the file and the declared range)
 * when it doesn't, unless `checkVersion` is false.
 *
 * ```ts
 * const { findComponents, propsOf, renameProp } = react();
 * ```
 */
export function react(options: ReactOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`react(): unknown option "${key}"`);
  }
  const seen = new Set<string>();
  const check = options.checkVersion === false ? null : (node: SgNode) => checkMajor(node, seen);

  return checked(
    {
      /** The React export an expression refers to (`useState`, `React.memo`), or null. */
      apiOf,

      // Read
      findComponents: read.findComponents,
      componentOf: read.componentOf,
      isComponent: read.isComponent,
      findCustomHooks: read.findCustomHooks,
      findHookCalls: read.findHookCalls,
      findState: read.findState,
      findEffects: read.findEffects,
      findMemos: read.findMemos,
      findRefs: read.findRefs,
      findContexts: read.findContexts,
      contextOf: read.contextOf,
      findContextUses: read.findContextUses,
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
      removePropTypes: write.removePropTypes,
      pruneImports: write.pruneImports,
    },
    check,
  );
}

export type React = ReturnType<typeof react>;

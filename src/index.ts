import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import * as read from "./read.ts";
import { staticValue } from "./values.ts";
import { checkMajor } from "./version.ts";

export type * from "./read.ts";
export type { ApiRef } from "./bindings.ts";
export type { Known } from "./values.ts";

export interface Nuqs2Options {
  /** Check that each file's package declares nuqs 2 (default `true`). */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The nuqs 2 model. Call it inside a step and destructure what you need.
 * Everything a query state says about the URL (keys, parsers, defaults,
 * options, setter calls) comes back as static data where the code writes it
 * as literals, and is flagged where it is computed. Each helper throws when
 * the file it is given isn't on nuqs 2, unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findQueryStates, findSetterCalls } = nuqs2();
 * ```
 */
export function nuqs2(options: Nuqs2Options = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`nuqs2(): unknown option "${key}"`);
  }
  const checked = new Set<string>();
  const checking = <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = options.checkVersion === false ? null : fileNodeOf(args[0]);
      if (node) checkMajor(node, checked);
      return helper(...args);
    };

  return {
    /** The nuqs export an expression refers to (`useQueryState`, `nuqs.parseAsInteger`), or null. */
    apiOf: checking(apiOf),
    /** The value of a literal expression, through `const`s and imports. */
    staticValue: checking(staticValue),

    findQueryStates: checking(read.findQueryStates),
    queryStateOf: checking(read.queryStateOf),
    parserOf: checking(read.parserOf),
    readOptions: checking(read.readOptions),
    findSetterCalls: checking(read.findSetterCalls),
    setterValueUsesOf: checking(read.setterValueUsesOf),
    findValueReads: checking(read.findValueReads),
    findParsers: checking(read.findParsers),
    findKeyMapUses: checking(read.findKeyMapUses),
    findAdapters: checking(read.findAdapters),
  };
}

/** The node whose file a helper reads: its first argument, or that record's `node`. */
function fileNodeOf(argument: unknown): SgNode | null {
  if (isNode(argument)) return argument;
  const node = (argument as { node?: unknown } | null | undefined)?.node;
  return isNode(node) ? node : null;
}

function isNode(value: unknown): value is SgNode {
  return typeof (value as SgNode | null | undefined)?.getRoot === "function";
}

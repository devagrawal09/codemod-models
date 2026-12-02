import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import * as read from "./read.ts";
import { staticValue } from "./values.ts";
import { majorOf, TABLES, type Major } from "./versions.ts";
import * as write from "./write.ts";

export type * from "./read.ts";
export type { ApiRef } from "./bindings.ts";
export type { Known } from "./values.ts";
export type { Major, MajorTable } from "./versions.ts";

export interface NuqsOptions {
  /** Force a major instead of reading it from the file's package.json. */
  version?: Major;
}

const OPTION_KEYS = ["version"];

/**
 * The nuqs model. Call it inside a step and destructure what you need.
 * Everything a query state says about the URL (keys, parsers, defaults,
 * options, setter calls) comes back as static data where the code writes it
 * as literals, and is flagged where it is computed.
 *
 * ```ts
 * const { findQueryStates, findSetterCalls } = nuqs();
 * ```
 */
export function nuqs(options: NuqsOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`nuqs(): unknown option "${key}"`);
  }
  if (options.version !== undefined && !(options.version in TABLES)) {
    throw new TypeError(`nuqs(): version must be 1 or 2, not ${options.version}`);
  }
  const detected = new Map<string, Major>();
  const versionOf = (node: SgNode): Major => majorOf(node, options.version, detected);

  return {
    /** nuqs's major for `node`'s file. */
    versionOf,
    /** What the major for `node`'s file supports. */
    tableOf: (node: SgNode) => TABLES[versionOf(node)],
    /** The nuqs export an expression refers to (`useQueryState`, `nuqs.parseAsInteger`), or null. */
    apiOf,
    /** The value of a literal expression, through `const`s and imports. */
    staticValue,

    // Read
    findQueryStates: read.findQueryStates,
    queryStateOf: read.queryStateOf,
    parserOf: read.parserOf,
    readOptions: read.readOptions,
    findSetterCalls: read.findSetterCalls,
    setterValueUsesOf: read.setterValueUsesOf,
    findValueReads: read.findValueReads,
    findParsers: read.findParsers,
    findKeyMapUses: read.findKeyMapUses,
    findAdapters: read.findAdapters,

    // Edit (1.x → 2)
    migrateQueryTypes: write.migrateQueryTypes,
    migrateParsersImport: write.migrateParsersImport,
  };
}

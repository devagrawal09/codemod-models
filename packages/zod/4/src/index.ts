import type { SgNode } from "codemod/ast-grep";

import { apiOf, useModules } from "./bindings.ts";
import * as errors from "./errors.ts";
import * as refinements from "./refinements.ts";
import * as schemas from "./schemas.ts";
import * as types from "./types.ts";
import { staticValue } from "./values.ts";
import { ALL_ZOD4_MODULES, zod4Modules } from "./version.ts";
import * as write from "./write.ts";

export type { ApiRef } from "./bindings.ts";
export type { ErrorCustomization, ErrorUse, IssueCode } from "./errors.ts";
export type { Refinement } from "./refinements.ts";
export type { MethodCall, Parse, Schema, SchemaMethod, Shape, ShapeField } from "./schemas.ts";
export type { InferredType, TypeReference } from "./types.ts";
export type { Known } from "./values.ts";
export type { Deprecation } from "./write.ts";

export interface Zod4Options {
  /**
   * Check that each file's package declares a `zod` that serves Zod 4
   * (default `true`). `false` reads every module that serves it.
   */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Zod 4 model, classic and Mini. Call it inside a step and destructure
 * what you need. It reads schemas, object shapes, refinements and checks,
 * custom errors, inferred types and ZodError handling, recognizing Zod only
 * through its import binding, and writes the moves Zod 4 itself asks for:
 * root imports and its deprecated APIs. Each helper first checks the file it
 * is given: the nearest package.json that declares `zod` must serve the Zod 4
 * API (from `zod` and `zod/mini` on 4.x, or the `zod/v4` subpaths from
 * 3.25), unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findSchemas, replaceDeprecated } = zod();
 * ```
 */
export function zod(options: Zod4Options = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`zod(): unknown option "${key}"`);
  }
  const cache = new Map<string, string[]>();
  const checking = <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = fileNodeOf(args[0]);
      useModules(options.checkVersion === false || !node ? ALL_ZOD4_MODULES : zod4Modules(node, cache));
      return helper(...args);
    };

  return {
    /** The Zod export an expression or type name refers to (`z.string`, `ZodError`), or null. */
    apiOf: checking(apiOf),
    /** The value of a literal expression, through `const`s and imports. */
    staticValue: checking(staticValue),

    schemaOf: checking(schemas.schemaOf),
    isSchema: checking(schemas.isSchema),
    findSchemas: checking(schemas.findSchemas),
    shapeOf: checking(schemas.shapeOf),
    findMethodCalls: checking(schemas.findMethodCalls),
    findParses: checking(schemas.findParses),
    findRefinements: checking(refinements.findRefinements),
    findErrorCustomizations: checking(errors.findErrorCustomizations),
    findErrorUses: checking(errors.findErrorUses),
    isZodError: checking(errors.isZodError),
    findIssueCodes: checking(errors.findIssueCodes),
    findInferredTypes: checking(types.findInferredTypes),
    findTypeReferences: checking(types.findTypeReferences),

    useRootImport: checking(write.useRootImport),
    findDeprecated: checking(write.findDeprecated),
    replaceDeprecated: checking(write.replaceDeprecated),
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

import type { SgNode } from "codemod/ast-grep";

import { apiOf, useModules } from "./bindings.ts";
import * as errors from "./errors.ts";
import * as refinements from "./refinements.ts";
import * as schemas from "./schemas.ts";
import * as types from "./types.ts";
import { staticValue } from "./values.ts";
import { ALL_ZOD3_MODULES, zod3Modules } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { ErrorCustomization, ErrorUse, IssueCode } from "./errors.ts";
export type { Refinement } from "./refinements.ts";
export type { MethodCall, Parse, Schema, SchemaMethod, Shape, ShapeField } from "./schemas.ts";
export type { InferredType, TypeReference } from "./types.ts";
export type { Known } from "./values.ts";

export interface Zod3Options {
  /**
   * Check that each file's package declares a `zod` that serves Zod 3
   * (default `true`). `false` reads every module that has served it.
   */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Zod 3 model. Call it inside a step and destructure what you need.
 * It reads schemas, object shapes, refinements, custom error messages,
 * inferred types and ZodError handling, recognizing Zod only through its
 * import binding. Each helper first checks the file it is given: the nearest
 * package.json that declares `zod` must serve the Zod 3 API (from `zod` on
 * 3.x, or `zod/v3` on later packages), unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findSchemas, findErrorCustomizations } = zod();
 * ```
 */
export function zod(options: Zod3Options = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`zod(): unknown option "${key}"`);
  }
  const cache = new Map<string, string[]>();
  const checking = <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = fileNodeOf(args[0]);
      useModules(options.checkVersion === false || !node ? ALL_ZOD3_MODULES : zod3Modules(node, cache));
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

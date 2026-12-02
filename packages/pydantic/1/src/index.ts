import type { SgNode } from "codemod/ast-grep";

import * as bindings from "./bindings.ts";
import * as calls from "./calls.ts";
import * as dataclasses from "./dataclasses.ts";
import * as errors from "./errors.ts";
import * as models from "./models.ts";
import type { Found } from "./requirements.ts";
import { argumentsOf } from "./syntax.ts";
import * as types from "./types.ts";
import * as validators from "./validators.ts";
import { staticValue } from "./values.ts";
import { ALL_MODULES, pydantic1Modules } from "./version.ts";

export type { ApiRef, ApiUse, Import, ImportedName } from "./bindings.ts";
export type { ApiCall, ModelCall, UnresolvedModelCall } from "./calls.ts";
export type { Dataclass } from "./dataclasses.ts";
export type { ErrorUse, ErrorUseKind } from "./errors.ts";
export type { Config, ConfigOption, Model, ModelField, ModelKind } from "./models.ts";
export type { Requirement } from "./requirements.ts";
export type { Argument } from "./syntax.ts";
export type { Constraint, ConstrainedType, CustomType, TypeUse } from "./types.ts";
export type { Validator } from "./validators.ts";
export { allRequirements, requirementsIn, requirementsOf } from "./requirements.ts";
export { CLASS_API, INSTANCE_API } from "./calls.ts";
export { CONSTRAINED_CLASSES, CONSTRAINED_FACTORIES, TYPE_NAMES } from "./types.ts";

export interface Pydantic1Options {
  /**
   * Check that each file's project declares a pydantic that serves
   * Pydantic 1 (default `true`). `false` reads every module that has served
   * it (`pydantic` and `pydantic.v1`).
   */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Pydantic 1 model. Call it inside a step and destructure what you
 * need. It reads models, fields, Config, validators, the model API used on
 * classes and instances, constrained and special types, settings,
 * dataclasses and ValidationError handling, recognizing Pydantic only
 * through its import binding. Each helper first checks the file it is
 * given: the nearest pyproject.toml, setup.py, setup.cfg, Pipfile or
 * requirements file that declares pydantic must install 1.x (where
 * `pydantic` serves Pydantic 1) or a later major (where `pydantic.v1` does),
 * unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findModels, findFields } = pydantic();
 * ```
 */
export function pydantic(options: Pydantic1Options = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`pydantic(): unknown option "${key}"`);
  }
  const cache = new Map<string, Found | null>();
  const checking = <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = fileNodeOf(args[0]);
      bindings.useModules(options.checkVersion === false || !node ? ALL_MODULES : pydantic1Modules(node, cache));
      return helper(...args);
    };

  return {
    /** The Pydantic export an expression refers to (`BaseModel`, `pydantic.Field`, `Extra.forbid`), or null. */
    apiOf: checking(bindings.apiOf),
    /** Pydantic import statements. */
    findImports: checking(bindings.findImports),
    /** Every place that names a Pydantic export, outside imports. */
    findApiUses: checking(bindings.findApiUses),
    /** Calls of Pydantic exports (`Field(...)`, `parse_obj_as(...)`), optionally only some names. */
    findCalls: checking(calls.findCalls),
    /** The value of a literal expression, through module-level constants and imports. */
    staticValue: checking(staticValue),
    /** A call's arguments in order, as `{ name, node, valueNode }`. */
    argumentsOf,

    findModels: checking(models.findModels),
    modelOf: checking(models.modelOf),
    isModel: checking(models.isModel),
    findFields: checking(models.findFields),
    fieldOf: checking(models.fieldOf),
    findConfigs: checking(models.findConfigs),
    configOptions: checking(models.configOptions),
    optionValue: checking((option: models.ConfigOption) => models.optionValue(option)),
    isOptionalAnnotation: models.isOptionalAnnotation,
    findValidators: checking(validators.findValidators),
    findDataclasses: checking(dataclasses.findDataclasses),

    findModelCalls: checking(calls.findModelCalls),
    findUnresolvedModelCalls: checking(calls.findUnresolvedModelCalls),
    receiverModel: checking((node: SgNode) => calls.receiverModel(node)),

    findConstrainedTypes: checking(types.findConstrainedTypes),
    findTypeUses: checking(types.findTypeUses),
    findCustomTypes: checking(types.findCustomTypes),
    findErrorUses: checking(errors.findErrorUses),
  };
}

/** The node whose file a helper reads: its first argument, or that record's `node`. */
function fileNodeOf(argument: unknown): SgNode | null {
  if (isNode(argument)) return argument;
  const node = (argument as { node?: unknown } | null | undefined)?.node;
  return isNode(node) ? node : null;
}

function isNode(value: unknown): value is SgNode {
  return !!value && typeof (value as SgNode).getRoot === "function" && typeof (value as SgNode).kind === "function";
}

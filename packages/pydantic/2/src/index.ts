import type { SgNode } from "codemod/ast-grep";

import * as bindings from "./bindings.ts";
import * as calls from "./calls.ts";
import * as dataclasses from "./dataclasses.ts";
import * as deprecated from "./deprecated.ts";
import * as errors from "./errors.ts";
import * as models from "./models.ts";
import type { Found } from "./requirements.ts";
import * as serializers from "./serializers.ts";
import { argumentsOf } from "./syntax.ts";
import * as types from "./types.ts";
import * as validators from "./validators.ts";
import { staticValue } from "./values.ts";
import { checkPydantic2 } from "./version.ts";

export type { ApiRef, ApiUse, Import, ImportedName } from "./bindings.ts";
export type { ApiCall, ModelCall, UnresolvedModelCall } from "./calls.ts";
export type { Dataclass } from "./dataclasses.ts";
export type { Deprecation } from "./deprecated.ts";
export type { ErrorUse, ErrorUseKind } from "./errors.ts";
export type { Config, ConfigOption, Model, ModelField, ModelKind } from "./models.ts";
export type { Requirement } from "./requirements.ts";
export type { ComputedField, Serializer } from "./serializers.ts";
export type { Argument } from "./syntax.ts";
export type { Constraint, ConstrainedType, CustomType, TypeAdapter, TypeUse } from "./types.ts";
export type { AnnotatedValidator, Validator, ValidatorApi, ValidatorMode } from "./validators.ts";
export { allRequirements, requirementsIn, requirementsOf } from "./requirements.ts";
export { CLASS_API, DEPRECATED_API, INSTANCE_API } from "./calls.ts";
export { FIELD_KEYWORDS, REMOVED_CONFIG, RENAMED_CONFIG } from "./deprecated.ts";
export { CONSTRAINED_FACTORIES, TYPE_NAMES } from "./types.ts";

export interface Pydantic2Options {
  /** Check that each file's project declares pydantic 2.x (default `true`). */
  checkVersion?: boolean;
}

const OPTION_KEYS = ["checkVersion"];

/**
 * The Pydantic 2 model. Call it inside a step and destructure what you
 * need. It reads models, fields, `model_config`, validators, serializers,
 * computed fields, the model API on classes and instances, TypeAdapters,
 * constrained and special types, dataclasses and validation errors, and
 * lists and rewrites the Pydantic 1 APIs Pydantic 2 deprecates. It
 * recognizes Pydantic only through its import binding (`pydantic`,
 * `pydantic_core`, `pydantic_settings`, never `pydantic.v1`). Each helper
 * first checks the file it is given: the nearest pyproject.toml, setup.py,
 * setup.cfg, Pipfile or requirements file that declares pydantic must
 * install 2.x, unless `checkVersion` is `false`.
 *
 * ```ts
 * const { findModels, replaceDeprecated } = pydantic();
 * ```
 */
export function pydantic(options: Pydantic2Options = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.includes(key)) throw new TypeError(`pydantic(): unknown option "${key}"`);
  }
  const cache = new Map<string, Found | null>();
  const checking = <A extends unknown[], R>(helper: (...args: A) => R) =>
    (...args: A): R => {
      const node = fileNodeOf(args[0]);
      if (options.checkVersion !== false && node) checkPydantic2(node, cache);
      return helper(...args);
    };

  return {
    /** The Pydantic export an expression refers to (`BaseModel`, `pydantic.Field`, `ConfigDict`), or null. */
    apiOf: checking(bindings.apiOf),
    /** Pydantic import statements. */
    findImports: checking(bindings.findImports),
    /** Every place that names a Pydantic export, outside imports. */
    findApiUses: checking(bindings.findApiUses),
    /** Calls of Pydantic exports (`Field(...)`, `TypeAdapter(...)`), optionally only some names. */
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
    optionValue: checking((option: models.ConfigOption) => models.optionValue(option)),
    isOptionalAnnotation: models.isOptionalAnnotation,
    annotatedMetadata: models.annotatedMetadata,
    findValidators: checking(validators.findValidators),
    findAnnotatedValidators: checking(validators.findAnnotatedValidators),
    findSerializers: checking(serializers.findSerializers),
    findComputedFields: checking(serializers.findComputedFields),
    findDataclasses: checking(dataclasses.findDataclasses),

    findModelCalls: checking(calls.findModelCalls),
    findUnresolvedModelCalls: checking(calls.findUnresolvedModelCalls),
    receiverModel: checking((node: SgNode) => calls.receiverModel(node)),

    findConstrainedTypes: checking(types.findConstrainedTypes),
    findTypeUses: checking(types.findTypeUses),
    findTypeAdapters: checking(types.findTypeAdapters),
    findCustomTypes: checking(types.findCustomTypes),
    findErrorUses: checking(errors.findErrorUses),

    /** Every deprecated Pydantic 1 API under `node`: `api`, `replacement`, `fixable`, and `reason` when it isn't. */
    findDeprecated: checking(deprecated.findDeprecated),
    /** Edits that move each fixable deprecated API to its replacement (and drop imports left unused when given a file's root). */
    replaceDeprecated: checking(deprecated.replaceDeprecated),
  };
}

function fileNodeOf(argument: unknown): SgNode | null {
  if (isNode(argument)) return argument;
  const node = (argument as { node?: unknown } | null | undefined)?.node;
  return isNode(node) ? node : null;
}

function isNode(value: unknown): value is SgNode {
  return !!value && typeof (value as SgNode).getRoot === "function" && typeof (value as SgNode).kind === "function";
}

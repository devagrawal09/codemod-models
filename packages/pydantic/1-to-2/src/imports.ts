// Imports Pydantic 2 moved or removed, rewritten statement by statement,
// plus the imports the other passes need.

import type { SgNode } from "codemod/ast-grep";
import { ensureImport, remove, replace } from "codemod/ast-edit";

import { manual, type Context } from "./shared.ts";

/** Where an import goes in Pydantic 2. */
interface Target {
  module: string;
  name: string;
}

/** Names Pydantic 2 moved (`pydantic._migration.MOVED_IN_V2`), plus BaseSettings, which moved to pydantic-settings. */
export const MOVED: Record<string, Target> = {
  "pydantic:BaseSettings": { module: "pydantic_settings", name: "BaseSettings" },
  "pydantic.env_settings:BaseSettings": { module: "pydantic_settings", name: "BaseSettings" },
  "pydantic.error_wrappers:ValidationError": { module: "pydantic", name: "ValidationError" },
  "pydantic.generics:GenericModel": { module: "pydantic", name: "BaseModel" },
  "pydantic:PyObject": { module: "pydantic", name: "ImportString" },
  "pydantic.types:PyObject": { module: "pydantic", name: "ImportString" },
  "pydantic.utils:to_camel": { module: "pydantic.alias_generators", name: "to_pascal" },
  "pydantic.utils:to_lower_camel": { module: "pydantic.alias_generators", name: "to_camel" },
  "pydantic.utils:version_info": { module: "pydantic.version", name: "version_info" },
};

/** Pydantic 1's error classes, which Pydantic 2 removed; `pydantic.v1` still has them. */
export const ERROR_CLASSES = new Set([
  "PydanticErrorMixin", "PydanticTypeError", "PydanticValueError", "ConfigError", "MissingError", "ExtraError", "NoneIsNotAllowedError",
  "NoneIsAllowedError", "WrongConstantError", "NotNoneError", "BoolError", "BytesError", "DictError", "EmailError", "UrlError",
  "StrError", "StrRegexError", "IntegerError", "FloatError", "DecimalError", "ListError", "SetError", "TupleError", "EnumError",
  "EnumMemberError", "PathError", "UUIDError", "DateError", "DateTimeError", "TimeError", "DurationError", "JsonError", "ColorError",
]);

/** Modules Pydantic 2 only keeps as deprecation shims: their names that are in `pydantic` go there. */
const SHIM_MODULES = new Set(["pydantic.class_validators", "pydantic.decorator", "pydantic.tools", "pydantic.error_wrappers", "pydantic.env_settings", "pydantic.generics"]);

/** `pydantic`'s names in Pydantic 2 that Pydantic 1 also had in a shim module. */
const TOP_LEVEL = new Set(["validator", "root_validator", "validate_arguments", "parse_obj_as", "parse_raw_as", "parse_file_as", "schema_of", "schema_json_of", "ValidationError"]);

/** Names Pydantic 2 removed with no replacement to import (`pydantic._migration.REMOVED_IN_V2`), by module. */
const REMOVED: Record<string, readonly string[]> = {
  pydantic: ["ConstrainedBytes", "ConstrainedDate", "ConstrainedDecimal", "ConstrainedFloat", "ConstrainedFrozenSet", "ConstrainedInt", "ConstrainedList", "ConstrainedSet", "ConstrainedStr", "JsonWrapper", "NoneBytes", "NoneStr", "NoneStrBytes", "Protocol", "Required", "StrBytes", "compiled", "create_model_from_namedtuple", "create_model_from_typeddict", "stricturl", "validate_model"],
  "pydantic.types": ["ConstrainedBytes", "ConstrainedDate", "ConstrainedDecimal", "ConstrainedFloat", "ConstrainedFrozenSet", "ConstrainedInt", "ConstrainedList", "ConstrainedSet", "ConstrainedStr", "JsonWrapper", "NoneBytes", "NoneStr", "NoneStrBytes", "StrBytes"],
  "pydantic.config": ["get_config", "inherit_config", "prepare_config"],
  "pydantic.main": ["validate_model"],
  "pydantic.networks": ["stricturl"],
  "pydantic.datetime_parse": ["*"],
  "pydantic.typing": ["*"],
  "pydantic.utils": ["*"],
  "pydantic.fields": ["ModelField"],
};

/** Where `module:name` goes, or null when it stays. */
export function targetOf(module: string, name: string): Target | null {
  const moved = MOVED[`${module}:${name}`];
  if (moved) return moved;
  if (module === "pydantic.errors" || (module === "pydantic" && ERROR_CLASSES.has(name))) {
    return { module: module === "pydantic" ? "pydantic.v1" : "pydantic.v1.errors", name };
  }
  if (SHIM_MODULES.has(module) && TOP_LEVEL.has(name)) return { module: "pydantic", name };
  return null;
}

function isRemoved(module: string, name: string): boolean {
  const names = REMOVED[module];
  if (!names) return false;
  // pydantic.utils:version_info and the like moved, so they aren't removed.
  return names.includes(name) || (names.includes("*") && !MOVED[`${module}:${name}`]);
}

/**
 * Rewrites each `from pydantic... import` statement whose names moved:
 * `from pydantic import BaseModel, BaseSettings` becomes `from pydantic
 * import BaseModel` and `from pydantic_settings import BaseSettings`.
 * Renamed names (`GenericModel` → `BaseModel`, `PyObject` →
 * `ImportString`) are renamed where they are used. The imports other
 * passes need join a statement for their module, or follow the first
 * Pydantic import. Removed names, and moved names reached through a module
 * (`pydantic.BaseSettings`), are left for a person.
 */
export function imports(context: Context): void {
  const { findImports, findApiUses } = context.model;
  const statements = findImports(context.root).filter((s) => s.kind === "from" && !s.module.startsWith("pydantic.v1"));
  const renames = new Map<string, string>();
  const groupsOf: { node: SgNode; groups: Map<string, string[]>; changed: boolean }[] = [];
  const imported = new Map<string, string>();
  for (const statement of statements) {
    for (const n of statement.names) if (!targetOf(statement.module, n.name)) imported.set(`${statement.module}:${n.name}`, n.local);
  }

  for (const statement of statements) {
    const groups = new Map<string, string[]>([[statement.module, []]]);
    let changed = false;
    for (const n of statement.names) {
      if (n.name === "*") {
        groups.get(statement.module)?.push("*");
        continue;
      }
      if (context.dropped.has(n.local)) {
        changed = true;
        continue;
      }
      if (n.name === "BaseSettings") context.settings = true;
      if (isRemoved(statement.module, n.name)) {
        manual(context, n.node, `${statement.module}.${n.name}`, `Pydantic 2 removed ${n.name}`);
      }
      const target = targetOf(statement.module, n.name);
      if (!target) {
        groups.get(statement.module)?.push(entry(n.name, n.local));
        continue;
      }
      changed = true;
      const aliased = n.local !== n.name;
      let local = aliased ? n.local : target.name;
      const existing = imported.get(`${target.module}:${target.name}`);
      if (existing && existing !== n.local) {
        // Already imported (`BaseModel` beside `GenericModel`): use that one.
        renames.set(n.local, existing);
        continue;
      }
      if (local !== n.local) renames.set(n.local, local);
      local = local || target.name;
      if (!groups.has(target.module)) groups.set(target.module, []);
      groups.get(target.module)?.push(entry(target.name, local));
    }
    groupsOf.push({ node: statement.node, groups, changed });
  }

  // Imports the other passes need.
  for (const [module, names] of context.needed) {
    for (const name of names) {
      const home = groupsOf.find((g) => g.groups.has(module)) ?? groupsOf[0];
      if (!home) {
        const { edit } = ensureImport(context.root, { from: module, name });
        if (edit) context.edits.push(edit);
        continue;
      }
      if (!home.groups.has(module)) home.groups.set(module, []);
      const list = home.groups.get(module) as string[];
      if (!list.includes(name)) list.push(name);
      home.changed = true;
    }
  }

  // A moved name joins a statement that already imports from its new module.
  for (const from of groupsOf) {
    const own = [...from.groups.keys()][0];
    for (const [module, names] of from.groups) {
      if (module === own || !names.length) continue;
      const into = groupsOf.find((g) => g !== from && [...g.groups.keys()][0] === module);
      if (!into) continue;
      const list = into.groups.get(module) as string[];
      for (const name of names) if (!list.includes(name)) list.push(name);
      from.groups.set(module, []);
      into.changed = true;
    }
  }

  for (const { node, groups, changed } of groupsOf) {
    if (!changed) continue;
    const indent = " ".repeat(node.range().start.column);
    const lines = [...groups].filter(([, names]) => names.length).map(([module, names]) => `from ${module} import ${names.join(", ")}`);
    context.edits.push(lines.length ? replace(node, lines.join(`\n${indent}`)) : remove(node));
  }

  for (const use of findApiUses(context.root)) {
    const target = targetOf(use.module, use.name.split(".")[0]);
    if (use.node.is("identifier")) {
      const renamed = renames.get(use.node.text());
      if (renamed) context.edits.push(replace(use.node, renamed));
      continue;
    }
    if (target || isRemoved(use.module, use.name.split(".")[0]) || use.name === "BaseSettings") {
      if (use.name === "BaseSettings") context.settings = true;
      manual(context, use.node, `${use.module}.${use.name}`, target ? `Pydantic 2 has it as ${target.module}.${target.name}` : `Pydantic 2 removed ${use.name}`);
    }
  }
}

function entry(name: string, local: string): string {
  return name === local ? name : `${name} as ${local}`;
}

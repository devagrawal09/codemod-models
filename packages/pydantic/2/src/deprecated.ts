// Pydantic 1 APIs that Pydantic 2 still runs but deprecates, and the edits
// that move code to their replacements: the model methods (`.dict()`,
// `parse_obj`...), `@validator`/`@root_validator`, `class Config`, `Extra`,
// `Field`'s old keywords, the `pydantic.tools` functions, `validate_arguments`
// and `pydantic_encoder`.

import { type Edit, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { code, ensureImport, insertAfter, remove, replace } from "codemod/ast-edit";

import { apiNamed, apiOf, findApiUses, findImports } from "./bindings.ts";
import { DEPRECATED_API, findCalls, findModelCalls, findUnresolvedModelCalls, type ModelCall } from "./calls.ts";
import { findConfigs, findModels, modelOf, optionValue, type Config } from "./models.ts";
import { argumentsOf, at, namedChildren, parameterNodes, strip, type Argument } from "./syntax.ts";
import { findCustomTypes } from "./types.ts";
import { findValidators, type Validator } from "./validators.ts";

export interface Deprecation {
  /** The use: a call, attribute, decorated function, `class Config`, keyword or name. */
  node: SgNode;
  /** What is deprecated: `BaseModel.dict`, `validator`, `Config`, `Field(min_items)`, `parse_obj_as`... */
  api: string;
  /** What replaces it. */
  replacement: string;
  /** Whether `replaceDeprecated` rewrites it. */
  fixable: boolean;
  /** Why it isn't fixable; null when it is. */
  reason: string | null;
}

/** Every deprecated Pydantic 1 API used under `node`, in source order. */
export function findDeprecated(node: SgNode): Deprecation[] {
  // No imports are asked for: ensureImport remembers each request for the
  // file, so a later replaceDeprecated would get fresh names.
  return collect(node, newContext(node, false)).map(({ edits: _edits, ...record }) => record);
}

/**
 * The edits that move each fixable deprecated API under `node` to its
 * Pydantic 2 replacement, adding the imports they need. When `node` is a
 * file's root, imports of the old names that nothing uses any more go too.
 */
export function replaceDeprecated(node: SgNode): Edit[] {
  const context = newContext(node);
  const found = collect(node, context);
  const edits = found.flatMap((d) => (d.fixable ? d.edits : []));
  const whole = node.is("module");
  if (edits.length && whole) edits.push(...retireImports(node, context));
  return [...context.imports.values()].filter((i) => !i.consumed).map((i) => i.edit).filter((e): e is Edit => !!e).concat(edits);
}

// ── Collection ─────────────────────────────────────────────────────────────

interface Found extends Deprecation {
  edits: Edit[];
}

interface PendingImport {
  from: string;
  /** The exported name, or `*` for `import module`. */
  name: string;
  /** The local name to use. */
  local: string;
  edit: Edit | null;
  /** Whether a retired import's place took it, so its own edit is dropped. */
  consumed: boolean;
}

interface Context {
  root: SgNode;
  imports: Map<string, PendingImport>;
  /** Start offsets of the uses of each old API name that the edits replace. */
  replaced: Set<number>;
  /** Whether `need` asks ensureImport for imports (not when only finding). */
  importing: boolean;
}

function newContext(node: SgNode, importing = true): Context {
  return { root: node.getRoot().root(), imports: new Map(), replaced: new Set(), importing };
}

function need(context: Context, from: string, name: string): string {
  const key = `${from}:${name}`;
  let hit = context.imports.get(key);
  if (!hit && !context.importing) return name === "*" ? from : name;
  if (!hit) {
    const made = name === "*" ? ensureImport(context.root, { from, namespace: from }) : ensureImport(context.root, { from, name });
    hit = { from, name, local: made.name, edit: made.edit, consumed: false };
    context.imports.set(key, hit);
  }
  return hit.local;
}

function collect(node: SgNode, context: Context = newContext(node)): Found[] {
  const out: Found[] = [
    ...modelCalls(node, context),
    ...validators(node, context),
    ...configs(node, context),
    ...extras(node, context),
    ...fieldKeywords(node),
    ...functions(node, context),
    ...customTypes(node),
  ];
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function fixed(node: SgNode, api: string, replacement: string, edits: Edit[]): Found {
  return { node, api, replacement, fixable: true, reason: null, edits };
}

function manual(node: SgNode, api: string, replacement: string, reason: string): Found {
  return { node, api, replacement, fixable: false, reason, edits: [] };
}

// ── Model methods ──────────────────────────────────────────────────────────

const DUMP_KEYWORDS = new Set(["include", "exclude", "by_alias", "exclude_unset", "exclude_defaults", "exclude_none"]);
const SCHEMA_KEYWORDS = new Set(["by_alias", "ref_template"]);

function modelCalls(node: SgNode, context: Context): Found[] {
  const out: Found[] = [];
  for (const call of findModelCalls(node)) {
    if (!call.deprecated) continue;
    out.push(modelCall(call, context));
  }
  for (const call of findUnresolvedModelCalls(node)) {
    const replacement = DEPRECATED_API[call.method];
    if (!replacement) continue;
    out.push(manual(call.node, `BaseModel.${call.method}`, replacement, `${at(call.node)}: couldn't tell that \`${call.receiverNode.text()}\` is a model`));
  }
  return out;
}

function modelCall(call: ModelCall, context: Context): Found {
  const api = `BaseModel.${call.method}`;
  const replacement = DEPRECATED_API[call.method];
  const name = call.attributeNode.field("attribute") as SgNode;
  const rename = (to = replacement) => replace(name, to);
  const args = call.called ? argumentsOf(call.node) : [];
  const keywords = args.filter((a) => a.name).map((a) => a.name as string);
  const splat = args.some((a) => a.node.is("dictionary_splat") || a.node.is("list_splat"));
  const unknown = (allowed: Set<string>) => keywords.filter((k) => !allowed.has(k));
  const no = (reason: string) => manual(call.node, api, replacement, `${at(call.node)}: ${reason}`);

  switch (call.method) {
    case "dict":
    case "json": {
      const allowed = new Set([...DUMP_KEYWORDS, ...(call.method === "json" ? ["indent"] : [])]);
      const bad = unknown(allowed);
      if (splat) return no(`\`.${call.method}(**...)\` passes keywords that can't be read`);
      if (bad.length) return no(`\`.${call.method}()\` takes ${bad.map((k) => `\`${k}=\``).join(", ")}, which \`${replacement}()\` doesn't`);
      return fixed(call.node, api, replacement, [rename()]);
    }
    case "copy": {
      const bad = unknown(new Set(["update", "deep"]));
      if (splat || bad.length) return no(`\`model_copy()\` takes only \`update=\` and \`deep=\`; ${bad.length ? bad.map((k) => `\`${k}=\``).join(", ") : "`**kwargs`"} has no equivalent`);
      return fixed(call.node, api, replacement, [rename()]);
    }
    case "schema": {
      const bad = unknown(SCHEMA_KEYWORDS);
      if (splat || bad.length) return no(`\`.schema()\` takes ${bad.join(", ") || "**kwargs"}`);
      return fixed(call.node, api, replacement, [rename()]);
    }
    case "parse_obj":
    case "validate":
    case "construct":
    case "__fields__":
    case "__fields_set__":
      return fixed(call.node, api, replacement, [rename()]);
    case "update_forward_refs":
      if (args.length) return no("`update_forward_refs(**localns)` passes a namespace; call `model_rebuild(_types_namespace=...)` instead");
      return fixed(call.node, api, replacement, [rename()]);
    case "from_orm": {
      if (!call.called) return no("`from_orm` is passed around uncalled; `model_validate` needs `from_attributes=True`");
      if (args.length !== 1 || args[0].name) return no("`from_orm()` takes one positional argument");
      return fixed(call.node, api, replacement, [rename(), appendItem(call.node.field("arguments") as SgNode, "from_attributes=True")]);
    }
    case "parse_raw": {
      if (args.length > 1 || args.some((a) => a.name)) return no("`parse_raw()` with `content_type=`, `encoding=`, `proto=` or `allow_pickle=` has no Pydantic 2 equivalent; parse the data yourself and call `model_validate`");
      return fixed(call.node, api, replacement, [rename()]);
    }
    case "parse_file": {
      if (!call.called || args.length !== 1 || args[0].name) return no("`parse_file()` with options has no Pydantic 2 equivalent; read the file and call `model_validate_json`");
      const path = need(context, "pathlib", "Path");
      return fixed(call.node, api, replacement, [replace(call.node, code(`$R.model_validate_json(${path}($P).read_text())`, { R: call.receiverNode, P: args[0].valueNode }))]);
    }
    case "schema_json": {
      if (!call.called || splat) return no("`schema_json` is passed around uncalled or with `**kwargs`");
      const schemaArgs = args.filter((a) => a.name && SCHEMA_KEYWORDS.has(a.name)).map((a) => a.node);
      const dumpArgs = args.filter((a) => !a.name || !SCHEMA_KEYWORDS.has(a.name)).map((a) => a.node);
      const json = need(context, "json", "*");
      const values: Record<string, SgNode | SgNode[]> = { R: call.receiverNode, S: schemaArgs, D: dumpArgs };
      return fixed(call.node, api, `json.dumps(model_json_schema())`, [
        replace(call.node, code(`${json}.dumps($R.model_json_schema($$$S)${dumpArgs.length ? ", $$$D" : ""})`, values)),
      ]);
    }
    default:
      return no(`\`${call.method}\` has no direct replacement`);
  }
}

// ── Validators ─────────────────────────────────────────────────────────────

function validators(node: SgNode, context: Context): Found[] {
  return findValidators(node).filter((v) => v.deprecated).map((v) => (v.kind === "field" ? fieldValidator(v, context) : rootValidator(v, context)));
}

function decoratorUse(v: Validator): SgNode {
  return v.decoratorNode.is("call") ? v.decoratorNode.field("function") as SgNode : v.decoratorNode;
}

function fieldValidator(v: Validator, context: Context): Found {
  const api = "validator";
  const replacement = "field_validator";
  const no = (reason: string) => manual(v.node, api, replacement, `${at(v.node)}: ${reason}`);
  if (v.dynamic) return no("the decorator takes arguments that can't be read");
  if (v.always) return no("`always=True` has no `field_validator` equivalent; set `validate_default=True` on the fields instead");
  if (v.eachItem) return no("`each_item=True` has no `field_validator` equivalent; validate the items with `Annotated[T, AfterValidator(...)]`");
  const edits: Edit[] = [];
  const fn = v.functionNode;
  if (fn.is("function_definition")) {
    const signature = rewriteSignature(fn, ["values", "field", "config"]);
    if (typeof signature === "string") return no(signature);
    edits.push(...signature);
  }
  const name = need(context, "pydantic", "field_validator");
  const fields = v.fields.map((f) => JSON.stringify(f));
  if (v.mode === "before") fields.push(`mode="before"`);
  if (!v.checkFields) fields.push("check_fields=False");
  edits.push(replace(v.decoratorNode, `${name}(${fields.join(", ")})`));
  context.replaced.add(decoratorUse(v).range().start.index);
  if (fn.is("function_definition") && !v.classmethod) edits.push(addClassmethod(v));
  return fixed(v.node, api, replacement, edits);
}

/**
 * Add `text` as the last item of an argument list or dict. `insertAfter` on
 * an item adds a line rather than a list item (a 2.1 gap), so this rewrites
 * the closing bracket.
 */
function appendItem(list: SgNode, text: string): Edit {
  const tokens = list.children();
  const close = tokens.at(-1) as SgNode;
  const before = tokens.at(-2);
  const empty = !namedChildren(list).length;
  const separator = empty || before?.text() === "," ? (before?.text() === "," ? " " : "") : ", ";
  return replace(close, `${separator}${text}${close.text()}`);
}

function addClassmethod(v: Validator): Edit {
  const decorators = v.node.children().filter((c) => c.is("decorator"));
  return insertAfter(decorators.at(-1) as SgNode, code("@classmethod"));
}

/**
 * Pydantic 1 passes `values`, `field` and `config` by parameter name;
 * Pydantic 2 passes one `info` (`info.data`, `info.field_name`). Edits that
 * rename them, or a reason they can't be.
 */
function rewriteSignature(fn: SgNode, names: string[]): Edit[] | string {
  const params = parameterNodes(fn);
  const list = namedChildren(fn.field("parameters"));
  if (list.some((p) => p.is("list_splat_pattern") || p.is("dictionary_splat_pattern"))) return "the validator takes `**kwargs`; Pydantic 2 passes `info` instead";
  const extra = params.slice(2).filter((p) => names.includes(p.text()));
  if (params.slice(2).length !== extra.length) return `the validator takes parameters Pydantic 2 doesn't pass (${params.slice(2).map((p) => p.text()).join(", ")})`;
  if (!extra.length) return [];
  const edits: Edit[] = [];
  const uses = new Map<string, SgNode[]>();
  for (const param of extra) uses.set(param.text(), referencesTo(fn, param));
  for (const use of uses.get("field") ?? []) {
    const parent = use.parent();
    if (!parent?.is("attribute") || parent.field("attribute")?.text() !== "name") return "the validator reads `field` beyond `field.name`; Pydantic 2 passes only `info.field_name`";
  }
  if ((uses.get("config") ?? []).length) return "the validator reads `config`; Pydantic 2's `info.config` is a dict, not a class";
  for (const use of uses.get("values") ?? []) edits.push(replace(use, "info.data"));
  for (const use of uses.get("field") ?? []) edits.push(replace(use.parent() as SgNode, "info.field_name"));
  const kept = list.slice(0, 2).map((p) => p.text());
  edits.push(replace(fn.field("parameters") as SgNode, `(${[...kept, "info"].join(", ")})`));
  return edits;
}

/** Identifiers in `fn`'s body that refer to the parameter `param`. */
function referencesTo(fn: SgNode, param: SgNode): SgNode[] {
  const body = fn.field("body");
  if (!body) return [];
  const { definition } = symbols("python");
  return body.findAll({ rule: { kind: "identifier", regex: `^${param.text()}$` } }).filter((id) => {
    const parent = id.parent();
    if (parent?.is("attribute") && parent.field("attribute")?.range().start.index === id.range().start.index) return false;
    if (parent?.is("keyword_argument") && parent.field("name")?.range().start.index === id.range().start.index) return false;
    const target = definition.get(id)?.[0]?.node;
    return !target || target.range().start.index === param.range().start.index;
  });
}

function rootValidator(v: Validator, context: Context): Found {
  const api = "root_validator";
  const replacement = "model_validator";
  const no = (reason: string) => manual(v.node, api, replacement, `${at(v.node)}: ${reason}`);
  if (v.dynamic) return no("the decorator takes arguments that can't be read");
  const fn = v.functionNode;
  if (!fn.is("function_definition")) return no("a reused root validator can't be moved; decorate the function with `@model_validator`");
  const name = need(context, "pydantic", "model_validator");
  context.replaced.add(decoratorUse(v).range().start.index);
  if (v.mode === "before") {
    const edits = [replace(v.decoratorNode, `${name}(mode="before")`)];
    if (!v.classmethod) edits.push(addClassmethod(v));
    return fixed(v.node, api, replacement, edits);
  }
  if (!v.skipOnFailure) {
    context.replaced.delete(decoratorUse(v).range().start.index);
    return no("Pydantic 2 requires `skip_on_failure=True` on a post root validator; add it, or move the check to `@model_validator(mode=\"after\")`");
  }
  const body = afterBody(fn);
  if (typeof body === "string") {
    context.replaced.delete(decoratorUse(v).range().start.index);
    return no(body);
  }
  const edits = [replace(v.decoratorNode, `${name}(mode="after")`), ...body];
  for (const other of v.otherDecoratorNodes) if (/^@\s*classmethod\b/.test(other.text())) edits.push(remove(other));
  return fixed(v.node, api, replacement, edits);
}

/**
 * A post root validator `(cls, values)` that only reads fields from
 * `values` (`values["x"]`, `values.get("x")`) and returns `values` becomes
 * an after validator on `self`. Edits for that, or why it can't.
 */
function afterBody(fn: SgNode): Edit[] | string {
  const params = parameterNodes(fn);
  if (params.length !== 2) return "the root validator doesn't take `(cls, values)`";
  const [cls, values] = params;
  if (referencesTo(fn, cls).length) return `the root validator uses \`${cls.text()}\`; as \`@model_validator(mode="after")\` it runs on the instance`;
  const edits: Edit[] = [];
  for (const use of referencesTo(fn, values)) {
    const parent = use.parent();
    const grand = parent?.parent();
    if (parent?.is("return_statement")) {
      edits.push(replace(use, "self"));
      continue;
    }
    if (parent?.is("subscript") && parent.field("value")?.range().start.index === use.range().start.index) {
      const key = stringKey(namedChildren(parent)[1]);
      const assigned = grand?.is("assignment") && grand.field("left")?.range().start.index === parent.range().start.index;
      if (key && !assigned && !grand?.is("augmented_assignment") && !grand?.is("delete_statement")) {
        edits.push(replace(parent, `self.${key}`));
        continue;
      }
    }
    if (parent?.is("attribute") && parent.field("attribute")?.text() === "get" && grand?.is("call")) {
      const [first, ...rest] = argumentsOf(grand);
      const key = first && !first.name ? stringKey(first.valueNode) : null;
      if (key && rest.length <= 1 && rest.every((r) => !r.name)) {
        edits.push(replace(grand, `self.${key}`));
        continue;
      }
    }
    return `the root validator uses \`${values.text()}\` as a dict (\`${(grand ?? parent ?? use).text().split("\n")[0]}\`); move it to \`@model_validator(mode="after")\` by hand`;
  }
  const last = namedChildren(fn.field("body")).at(-1);
  if (!last?.is("return_statement") || strip(namedChildren(last)[0])?.text() !== values.text()) return `the root validator doesn't end with \`return ${values.text()}\``;
  edits.push(replace(fn.field("parameters") as SgNode, "(self)"));
  return edits;
}

function stringKey(node: SgNode | null | undefined): string | null {
  const value = strip(node);
  if (!value?.is("string")) return null;
  const text = value.children().filter((c) => c.is("string_content")).map((c) => c.text()).join("");
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(text) && !/^[rRbBfF]/.test(value.text()) ? text : null;
}

// ── Config ─────────────────────────────────────────────────────────────────

/** Pydantic 1 config keys Pydantic 2 renamed. */
export const RENAMED_CONFIG: Record<string, string> = {
  allow_population_by_field_name: "populate_by_name",
  anystr_lower: "str_to_lower",
  anystr_strip_whitespace: "str_strip_whitespace",
  anystr_upper: "str_to_upper",
  keep_untouched: "ignored_types",
  max_anystr_length: "str_max_length",
  min_anystr_length: "str_min_length",
  orm_mode: "from_attributes",
  schema_extra: "json_schema_extra",
  validate_all: "validate_default",
};

/** Pydantic 1 config keys Pydantic 2 removed. */
export const REMOVED_CONFIG = new Set([
  "allow_mutation", "error_msg_templates", "fields", "getter_dict", "smart_union", "underscore_attrs_are_private",
  "json_loads", "json_dumps", "copy_on_model_validation", "post_init_call",
]);

function configs(node: SgNode, context: Context): Found[] {
  const out: Found[] = [];
  for (const config of findConfigs(node)) {
    if (config.kind === "class") out.push(configClass(config, context));
    const encoders = config.options.find((o) => o.name === "json_encoders");
    if (encoders) out.push(manual(encoders.node, "json_encoders", "field_serializer", `${at(encoders.node)}: \`json_encoders\` is deprecated; serialize those types with \`@field_serializer\` or \`PlainSerializer\``));
  }
  return out;
}

function configClass(config: Config, context: Context): Found {
  const api = "Config";
  const settings = modelOf(config.modelNode)?.kind === "settings";
  const replacement = settings ? "model_config = SettingsConfigDict(...)" : "model_config = ConfigDict(...)";
  const no = (reason: string) => manual(config.node, api, replacement, `${at(config.node)}: ${reason}`);
  if (findConfigs(config.modelNode).some((c) => c.kind === "dict")) return no("the model sets `model_config` too");
  const bases = namedChildren(config.node.field("superclasses"));
  const foreign = bases.filter((b) => !/\.Config$/.test(b.text()) || !modelOf(b.is("attribute") ? b.field("object") as SgNode : b));
  if (foreign.length) return no(`\`class Config(${foreign.map((b) => b.text()).join(", ")})\` inherits options from a class that isn't a model's Config`);
  const entries: string[] = [];
  for (const option of config.options) {
    if (option.kind === "method") return no(`\`${option.name}\` is a method; Pydantic 2 takes a function in \`model_config\``);
    let key = RENAMED_CONFIG[option.name] ?? option.name;
    let value = option.valueNode.text();
    const literal = optionValue(option);
    if (option.name === "extra" && typeof literal === "string") value = JSON.stringify(literal);
    if (option.name === "allow_mutation") {
      if (typeof literal !== "boolean") return no("`allow_mutation` isn't a literal");
      key = "frozen";
      value = literal ? "False" : "True";
    } else if (option.name === "underscore_attrs_are_private" || option.name === "smart_union") {
      if (literal !== true) return no(`\`${option.name} = ${option.valueNode.text()}\` has no Pydantic 2 equivalent`);
      continue;
    } else if (REMOVED_CONFIG.has(option.name)) {
      return no(`\`${option.name}\` was removed in Pydantic 2`);
    }
    if (settings && option.name === "fields") return no("`fields` was removed; set `validation_alias` on each field");
    entries.push(`${key}=${value}`);
  }
  const factory = settings ? need(context, "pydantic_settings", "SettingsConfigDict") : need(context, "pydantic", "ConfigDict");
  const oneLine = `model_config = ${factory}(${entries.join(", ")})`;
  const text = oneLine.length <= 88 ? oneLine : `model_config = ${factory}(\n${entries.map((e) => `    ${e},`).join("\n")}\n)`;
  for (const option of config.options) {
    const extra = option.name === "extra" ? apiOf(option.valueNode) : null;
    if (extra?.name.startsWith("Extra.")) context.replaced.add(option.valueNode.range().start.index);
  }
  // A template of an assignment is refused in a statement's place (a 2.1 gap), plain text isn't.
  return fixed(config.node, api, replacement, [replace(config.node, text)]);
}

function extras(node: SgNode, context: Context): Found[] {
  const out: Found[] = [];
  for (const use of findApiUses(node)) {
    if (!/^Extra\.(allow|ignore|forbid)$/.test(use.name)) continue;
    if (use.node.ancestors().some((a) => a.is("class_definition") && a.field("name")?.text() === "Config" && modelOf(a.parent()?.parent() ?? a))) continue;
    context.replaced.add(use.node.range().start.index);
    out.push(fixed(use.node, "Extra", `"${use.name.slice(6)}"`, [replace(use.node, `"${use.name.slice(6)}"`)]));
  }
  return out;
}

// ── Field ──────────────────────────────────────────────────────────────────

/** `Field()`'s keywords in Pydantic 2. */
export const FIELD_KEYWORDS = new Set([
  "default", "default_factory", "alias", "alias_priority", "validation_alias", "serialization_alias", "title",
  "field_title_generator", "description", "examples", "exclude", "discriminator", "deprecated", "json_schema_extra",
  "frozen", "validate_default", "repr", "init", "init_var", "kw_only", "pattern", "strict", "coerce_numbers_to_str",
  "gt", "ge", "lt", "le", "multiple_of", "allow_inf_nan", "max_digits", "decimal_places", "min_length", "max_length",
  "union_mode", "fail_fast",
]);

const RENAMED_FIELD: Record<string, string> = { min_items: "min_length", max_items: "max_length", regex: "pattern" };

function fieldKeywords(node: SgNode): Found[] {
  const out: Found[] = [];
  for (const call of findCalls(node, ["Field"])) {
    const args = argumentsOf(call.node);
    const extra: Argument[] = [];
    const onSettings = findModels(call.node.getRoot().root()).some((m) => m.kind === "settings" && call.node.ancestors().some((a) => a.range().start.index === m.node.range().start.index));
    for (const arg of args) {
      if (!arg.name || FIELD_KEYWORDS.has(arg.name)) continue;
      const keyword = arg.node.field("name") as SgNode;
      if (RENAMED_FIELD[arg.name]) {
        out.push(fixed(arg.node, `Field(${arg.name})`, RENAMED_FIELD[arg.name], [replace(keyword, RENAMED_FIELD[arg.name])]));
      } else if (arg.name === "allow_mutation") {
        const value = strip(arg.valueNode)?.text();
        if (value === "False") out.push(fixed(arg.node, "Field(allow_mutation)", "frozen", [replace(arg.node, "frozen=True")]));
        else if (value === "True") out.push(fixed(arg.node, "Field(allow_mutation)", "frozen", [remove(arg.node)]));
        else out.push(manual(arg.node, "Field(allow_mutation)", "frozen", `${at(arg.node)}: \`allow_mutation\` isn't a literal`));
      } else if (arg.name === "const" || arg.name === "unique_items" || arg.name === "include") {
        out.push(manual(arg.node, `Field(${arg.name})`, arg.name === "const" ? "Literal[...]" : arg.name === "unique_items" ? "a set or a validator" : "exclude", `${at(arg.node)}: \`${arg.name}=\` was removed in Pydantic 2`));
      } else if (onSettings && arg.name === "env") {
        out.push(manual(arg.node, "Field(env)", "validation_alias", `${at(arg.node)}: pydantic-settings 2 ignores \`env=\`; use \`validation_alias\``));
      } else {
        extra.push(arg);
      }
    }
    if (!extra.length) continue;
    const existing = args.find((a) => a.name === "json_schema_extra");
    const pairs = extra.map((a) => `"${a.name}": ${a.valueNode.text()}`).join(", ");
    const api = `Field(${extra.map((a) => a.name).join(", ")})`;
    if (existing && !strip(existing.valueNode)?.is("dictionary")) {
      out.push(manual(call.node, api, "json_schema_extra", `${at(call.node)}: extra keywords go in \`json_schema_extra\`, which is already set to something other than a dict`));
      continue;
    }
    const edits: Edit[] = extra.slice(1).map((a) => remove(a.node));
    if (existing) {
      edits.push(remove(extra[0].node));
      edits.push(appendItem(strip(existing.valueNode) as SgNode, pairs));
    } else {
      edits.push(replace(extra[0].node, `json_schema_extra={${pairs}}`));
    }
    out.push(fixed(call.node, api, "json_schema_extra", edits));
  }
  return out;
}

// ── Functions ──────────────────────────────────────────────────────────────

const TOOLS = ["parse_obj_as", "parse_raw_as", "parse_file_as", "schema_of", "schema_json_of"];

function functions(node: SgNode, context: Context): Found[] {
  const out: Found[] = [];
  for (const call of findCalls(node, TOOLS)) {
    const args = argumentsOf(call.node);
    const [type, value, ...rest] = args;
    const no = (reason: string) => manual(call.node, call.name, "TypeAdapter", `${at(call.node)}: ${reason}`);
    if (!type || type.name || args.some((a) => a.node.is("dictionary_splat") || a.node.is("list_splat"))) {
      out.push(no(`\`${call.name}()\`'s arguments can't be read`));
      continue;
    }
    const adapter = () => need(context, "pydantic", "TypeAdapter");
    const values = { T: type.valueNode, V: value?.valueNode ?? null };
    if (call.name === "parse_obj_as" || call.name === "parse_raw_as" || call.name === "parse_file_as") {
      if (!value || value.name || rest.length) {
        out.push(no(`\`${call.name}()\` with keywords (\`type_name=\`, \`content_type=\`...) has no Pydantic 2 equivalent`));
        continue;
      }
      const ta = adapter();
      const template = call.name === "parse_obj_as"
        ? `${ta}($T).validate_python($V)`
        : call.name === "parse_raw_as"
          ? `${ta}($T).validate_json($V)`
          : `${ta}($T).validate_json(${need(context, "pathlib", "Path")}($V).read_text())`;
      context.replaced.add(call.calleeNode.range().start.index);
      out.push(fixed(call.node, call.name, "TypeAdapter", [replace(call.node, code(template, values))]));
      continue;
    }
    const schemaArgs = args.slice(1).filter((a) => a.name && SCHEMA_KEYWORDS.has(a.name));
    const others = args.slice(1).filter((a) => !a.name || !SCHEMA_KEYWORDS.has(a.name));
    if (call.name === "schema_of" && others.length) {
      out.push(no("`schema_of(title=...)` has no `TypeAdapter.json_schema()` equivalent"));
      continue;
    }
    const ta = adapter();
    const schema = `${ta}($T).json_schema($$$S)`;
    const template = call.name === "schema_of" ? schema : `${need(context, "json", "*")}.dumps(${schema}${others.length ? ", $$$D" : ""})`;
    context.replaced.add(call.calleeNode.range().start.index);
    out.push(fixed(call.node, call.name, "TypeAdapter", [replace(call.node, code(template, { T: type.valueNode, S: schemaArgs.map((a) => a.node), D: others.map((a) => a.node) }))]));
  }
  for (const use of findApiUses(node)) {
    if (use.name === "validate_arguments") {
      const name = need(context, "pydantic", "validate_call");
      context.replaced.add(use.node.range().start.index);
      out.push(fixed(use.node, "validate_arguments", "validate_call", [replace(use.node, name)]));
    } else if (use.name === "pydantic_encoder") {
      const name = need(context, "pydantic_core", "to_jsonable_python");
      context.replaced.add(use.node.range().start.index);
      out.push(fixed(use.node, "pydantic_encoder", "pydantic_core.to_jsonable_python", [replace(use.node, name)]));
    } else if (use.name === "Color" && use.module.startsWith("pydantic")) {
      out.push(manual(use.node, "pydantic.color.Color", "pydantic_extra_types.color.Color", `${at(use.node)}: \`Color\` moved to the pydantic-extra-types package`));
    }
  }
  return out;
}

function customTypes(node: SgNode): Found[] {
  return findCustomTypes(node)
    .filter((t) => t.deprecated)
    .map((t) => manual(t.node, "__get_validators__", "__get_pydantic_core_schema__", `${at(t.node)}: \`${t.name}\` hooks in with \`${t.hooks.join("`/`")}\`; implement \`__get_pydantic_core_schema__\``));
}

// ── Imports ────────────────────────────────────────────────────────────────

const RETIRABLE = new Set(["validator", "root_validator", "Extra", "validate_arguments", "pydantic_encoder", ...TOOLS]);

/** Remove imported names whose every use the edits replaced. */
function retireImports(root: SgNode, context: Context): Edit[] {
  const edits: Edit[] = [];
  for (const statement of findImports(root)) {
    if (statement.kind !== "from") continue;
    const retired = statement.names.filter((n) => {
      if (!RETIRABLE.has(n.name)) return false;
      const uses = root.findAll({ rule: { kind: "identifier", regex: `^${n.local}$` } }).filter((id) => {
        if (id.ancestors().some((a) => a.is("import_from_statement") || a.is("import_statement"))) return false;
        const parent = id.parent();
        if (parent?.is("attribute") && parent.field("attribute")?.range().start.index === id.range().start.index) return false;
        if (parent?.is("keyword_argument") && parent.field("name")?.range().start.index === id.range().start.index) return false;
        return apiNamed(id, [n.name]) !== null;
      });
      return uses.every((u) => context.replaced.has(u.range().start.index));
    });
    if (!retired.length) continue;
    // New imports go where an old one from the same module was, so the
    // statement's edits don't meet ensureImport's insertion after it. A
    // module's later requests share its first request's edit (ensureImport
    // merges them), so they all go in together.
    const imported = new Set(findImports(root).flatMap((s) => s.names.map((n) => `${s.module}:${n.name}`)));
    const pendingFrom = (module: string) =>
      [...context.imports.values()].filter((p) => !p.consumed && p.from === module && p.name !== "*" && (p.edit || !imported.has(`${p.from}:${p.name}`)));
    let rest = retired;
    const here = pendingFrom(statement.module);
    if (here.length && here.some((p) => p.edit)) {
      for (const p of here) p.consumed = true;
      edits.push(replace(retired[0].node, here.map(entryText).join(", ")));
      rest = retired.slice(1);
    }
    if (!rest.length) continue;
    if (rest.length === statement.names.length) {
      const first = [...context.imports.values()].find((p) => p.edit && !p.consumed);
      const group = first ? (first.name === "*" ? [first] : pendingFrom(first.from)) : [];
      if (first) {
        for (const p of group) p.consumed = true;
        edits.push(replace(statement.node, first.name === "*" ? importText(first) : `from ${first.from} import ${group.map(entryText).join(", ")}`));
      } else {
        edits.push(remove(statement.node));
      }
    } else {
      edits.push(...rest.map((n) => remove(n.node)));
    }
  }
  return edits;
}

function entryText(p: PendingImport): string {
  return p.local === p.name ? p.name : `${p.name} as ${p.local}`;
}

function importText(p: PendingImport): string {
  if (p.name === "*") return p.local === p.from ? `import ${p.from}` : `import ${p.from} as ${p.local}`;
  return `from ${p.from} import ${p.local === p.name ? p.name : `${p.name} as ${p.local}`}`;
}

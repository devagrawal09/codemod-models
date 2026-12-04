// Models: classes that extend BaseModel, GenericModel or BaseSettings
// (directly or through the workspace's own base classes), their fields and
// their Config.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import { apiNamed, apiOf } from "./bindings.ts";
import {
  argumentsOf,
  assignmentOf,
  bodyStatements,
  keywordOf,
  namedChildren,
  positionalOf,
  strip,
} from "./syntax.ts";
import { staticValue } from "./values.ts";

export type ModelKind = "model" | "generic" | "settings";

export interface Model {
  /** The `class_definition`. */
  node: SgNode;
  nameNode: SgNode;
  name: string;
  /** `model` for BaseModel, `generic` for GenericModel, `settings` for BaseSettings, inherited from a workspace base. */
  kind: ModelKind;
  /** The class's base expressions, in order (keywords left out). */
  baseNodes: SgNode[];
  /** The workspace model class it extends, when its Pydantic base comes through one. */
  baseModelNode: SgNode | null;
  /** Whether it declares `__root__` (a custom root type). */
  root: boolean;
  /** Whether it is generic: GenericModel, or `Generic[...]` among its bases. */
  generic: boolean;
}

const MODEL_BASES: Record<string, ModelKind> = { BaseModel: "model", GenericModel: "generic", BaseSettings: "settings" };

/** Every model class in `node`'s subtree, in source order. */
export function findModels(node: SgNode): Model[] {
  const classes = node.is("class_definition") ? [node, ...node.findAll({ rule: { kind: "class_definition" } })] : node.findAll({ rule: { kind: "class_definition" } });
  return classes.map((c) => modelRecord(c)).filter((m): m is Model => m !== null);
}

/** Whether `node` is a model class, or a name that refers to one. */
export function isModel(node: SgNode): boolean {
  return modelOf(node) !== null && (node.is("class_definition") || classOfName(node) !== null);
}

/**
 * The model `node` is (a model class), names (an identifier or attribute
 * that resolves to one), or sits inside (its innermost enclosing model
 * class); null otherwise.
 */
export function modelOf(node: SgNode): Model | null {
  if (node.is("class_definition")) return modelRecord(node);
  const named = classOfName(node);
  if (named) return modelRecord(named);
  for (const ancestor of node.ancestors()) {
    if (ancestor.is("class_definition")) {
      const model = modelRecord(ancestor);
      if (model) return model;
    }
  }
  return null;
}

/** The workspace class a name refers to, through imports; null when it isn't one. */
export function classOfName(node: SgNode | null | undefined): SgNode | null {
  let target = strip(node);
  if (!target) return null;
  if (target.is("subscript")) target = target.field("value");
  if (target?.is("attribute")) target = target.field("attribute");
  if (!target?.is("identifier")) return null;
  const parent = target.parent();
  if (parent?.is("class_definition") && parent.field("name")?.text() === target.text() && parent.field("name")?.range().start.index === target.range().start.index) return parent;
  const definition = symbols("python").definition.get(target)?.[0];
  const defined = definition?.node;
  if (!defined) return null;
  if (defined.is("class_definition")) return defined;
  const owner = defined.parent();
  return owner?.is("class_definition") && owner.field("name")?.range().start.index === defined.range().start.index ? owner : null;
}

const recordCache = new Map<string, Model | null>();
const visiting = new Set<string>();

function keyOf(node: SgNode): string {
  return `${node.getRoot().filename()}#${node.range().start.index}:${node.getRoot().root().text().length}`;
}

function modelRecord(cls: SgNode): Model | null {
  const key = keyOf(cls);
  if (recordCache.has(key)) return recordCache.get(key) ?? null;
  if (visiting.has(key)) return null;
  visiting.add(key);
  try {
    const record = build(cls);
    recordCache.set(key, record);
    return record;
  } finally {
    visiting.delete(key);
  }
}

function build(cls: SgNode): Model | null {
  const nameNode = cls.field("name");
  if (!nameNode) return null;
  const baseNodes = namedChildren(cls.field("superclasses")).filter((b) => !b.is("keyword_argument"));
  let kind: ModelKind | null = null;
  let baseModelNode: SgNode | null = null;
  let generic = false;
  for (const base of baseNodes) {
    const target = base.is("subscript") ? base.field("value") : base;
    if (target?.text().replace(/^typing\./, "") === "Generic") {
      generic = true;
      continue;
    }
    const api = apiNamed(target, Object.keys(MODEL_BASES));
    if (api) {
      kind ??= MODEL_BASES[api];
      if (api === "GenericModel") generic = true;
      continue;
    }
    const parent = classOfName(target);
    const parentModel = parent ? modelRecord(parent) : null;
    if (parentModel) {
      kind ??= parentModel.kind;
      baseModelNode ??= parent;
      if (parentModel.generic) generic = generic || base.is("subscript");
    }
  }
  if (!kind) return null;
  const root = bodyStatements(cls).some((s) => assignmentOf(s)?.field("left")?.text() === "__root__");
  return { node: cls, nameNode, name: nameNode.text(), kind, baseNodes, baseModelNode, root, generic };
}

// ── Fields ─────────────────────────────────────────────────────────────────

export interface ModelField {
  /** The class-body statement. */
  node: SgNode;
  /** The `assignment` inside it. */
  assignmentNode: SgNode;
  name: string;
  nameNode: SgNode;
  /** The annotation (`type` node), or null for `x = 5`. */
  annotationNode: SgNode | null;
  /** Whether the field has an annotation. Pydantic 1 infers un-annotated fields from their default. */
  annotated: boolean;
  /** What is assigned: a default, `...`, or a `Field(...)` call; null for `x: int`. */
  valueNode: SgNode | null;
  /** The `Field(...)` call when the value is one. */
  fieldCallNode: SgNode | null;
  /** The default value: the assigned value, or `Field`'s first argument or `default=`; null when there is none (`...` counts as none). */
  defaultNode: SgNode | null;
  /** `Field(default_factory=...)`. */
  defaultFactoryNode: SgNode | null;
  /** Whether validation requires a value. An `Optional`/`Any` field without a default is not required in Pydantic 1. */
  required: boolean;
  /** Whether the annotation allows None: `Optional[X]`, `Union[X, None]`, `X | None`, `None`, `Any`. */
  optional: boolean;
  /** `Field(alias=...)` when it is a literal. */
  alias: string | null;
  /** The model class. */
  modelNode: SgNode;
}

/**
 * The fields of every model in `node`'s subtree (or of the model `node`
 * is), in declaration order. Leaves out `ClassVar`s, names that start with
 * an underscore, `__root__` stays (it is the root field), methods, nested
 * classes, and un-annotated assignments of functions, lambdas or
 * descriptors.
 */
export function findFields(node: SgNode): ModelField[] {
  const models = node.is("class_definition") ? [modelRecord(node)].filter(Boolean) as Model[] : findModels(node);
  return models.flatMap((model) => fieldsOf(model.node));
}

/** The field a node declares or sits in; null otherwise. */
export function fieldOf(node: SgNode): ModelField | null {
  const statement = node.is("expression_statement") ? node : node.ancestors().find((a) => a.is("expression_statement"));
  const cls = statement?.parent()?.parent();
  if (!statement || !cls?.is("class_definition") || !modelRecord(cls)) return null;
  return fieldsOf(cls).find((f) => f.node.range().start.index === statement.range().start.index) ?? null;
}

function fieldsOf(cls: SgNode): ModelField[] {
  const out: ModelField[] = [];
  for (const statement of bodyStatements(cls)) {
    const assignment = assignmentOf(statement);
    const nameNode = assignment?.field("left");
    if (!assignment || !nameNode?.is("identifier")) continue;
    const name = nameNode.text();
    if (name.startsWith("_") && name !== "__root__") continue;
    const annotationNode = assignment.field("type");
    if (annotationNode && /^(typing\.)?ClassVar\b/.test(unquoteAnnotation(annotationNode.text()))) continue;
    const valueNode = assignment.field("right");
    if (!annotationNode && (!valueNode || isNotAField(valueNode))) continue;
    const fieldCallNode = valueNode?.is("call") && apiNamed(valueNode.field("function"), ["Field"]) ? valueNode : null;
    let defaultNode: SgNode | null = null;
    let defaultFactoryNode: SgNode | null = null;
    let explicitRequired = false;
    if (fieldCallNode) {
      const first = positionalOf(fieldCallNode)[0] ?? keywordOf(fieldCallNode, "default");
      if (first && strip(first)?.is("ellipsis")) explicitRequired = true;
      else defaultNode = first ?? null;
      defaultFactoryNode = keywordOf(fieldCallNode, "default_factory");
    } else if (valueNode) {
      if (strip(valueNode)?.is("ellipsis")) explicitRequired = true;
      else defaultNode = valueNode;
    }
    const optional = annotationNode ? isOptionalAnnotation(annotationNode.text()) : false;
    const required = explicitRequired || (!defaultNode && !defaultFactoryNode && !optional);
    const aliasValue = fieldCallNode ? staticValue(keywordOf(fieldCallNode, "alias")) : undefined;
    out.push({
      node: statement,
      assignmentNode: assignment,
      name,
      nameNode,
      annotationNode,
      annotated: !!annotationNode,
      valueNode,
      fieldCallNode,
      defaultNode,
      defaultFactoryNode,
      required,
      optional,
      alias: typeof aliasValue === "string" ? aliasValue : null,
      modelNode: cls,
    });
  }
  return out;
}

function isNotAField(value: SgNode): boolean {
  const v = strip(value);
  if (!v) return true;
  if (v.is("lambda")) return true;
  if (v.is("call")) {
    const callee = v.field("function");
    const api = apiOf(callee);
    if (api && (api.name === "validator" || api.name === "root_validator")) return true;
    if (callee?.is("call") && apiNamed(callee.field("function"), ["validator", "root_validator"])) return true;
    if (callee?.is("identifier") && ["property", "classmethod", "staticmethod"].includes(callee.text())) return true;
  }
  return false;
}

/** The annotation text without surrounding quotes (a forward reference). */
export function unquoteAnnotation(text: string): string {
  const t = text.trim();
  return /^(['"]).*\1$/s.test(t) ? t.slice(1, -1).trim() : t;
}

/** Whether an annotation allows None (so Pydantic 1 gives the field a None default). */
export function isOptionalAnnotation(text: string): boolean {
  const t = unquoteAnnotation(text).replace(/\s+/g, "");
  if (t === "None" || t === "Any" || t === "typing.Any") return true;
  const generic = /^(?:typing(?:_extensions)?\.)?([A-Za-z]+)\[(.*)\]$/s.exec(t);
  if (generic) {
    const [, head, inner] = generic;
    if (head === "Optional") return true;
    if (head === "Union") return splitTop(inner, ",").some((part) => part === "None" || isOptionalAnnotation(part));
    if (head === "Annotated") return isOptionalAnnotation(splitTop(inner, ",")[0] ?? "");
  }
  const parts = splitTop(t, "|");
  return parts.length > 1 && parts.some((part) => part === "None");
}

/** Split at `sep` outside brackets and quotes. */
export function splitTop(text: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = "";
      continue;
    }
    if (c === "'" || c === '"') quote = c;
    else if (c === "[" || c === "(" || c === "{") depth++;
    else if (c === "]" || c === ")" || c === "}") depth--;
    else if (c === sep && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out.filter((p) => p.length);
}

// ── Config ─────────────────────────────────────────────────────────────────

export interface ConfigOption {
  name: string;
  /** The assignment statement, keyword argument or method. */
  node: SgNode;
  /** The value, or the method's `function_definition`. */
  valueNode: SgNode;
  /** `value` for `orm_mode = True`, `method` for `def schema_extra(...)`. */
  kind: "value" | "method";
}

export interface Config {
  /** The inner `class Config`, or the model class for class keywords (`class M(BaseModel, extra=Extra.forbid)`). */
  node: SgNode;
  /** `class` for an inner Config class, `keywords` for class keywords. */
  kind: "class" | "keywords";
  /** The model class. */
  modelNode: SgNode;
  /** The Config class's own bases (`class Config(Base.Config)`); empty for keywords. */
  baseNodes: SgNode[];
  options: ConfigOption[];
}

/** Every model's Config under `node`: its inner `class Config` and its class keywords. */
export function findConfigs(node: SgNode): Config[] {
  const models = node.is("class_definition") ? [modelRecord(node)].filter(Boolean) as Model[] : findModels(node);
  const out: Config[] = [];
  for (const model of models) {
    const keywords = argumentsOf(model.node.field("superclasses")).filter((a) => a.name && a.name !== "metaclass");
    if (keywords.length) {
      out.push({
        node: model.node,
        kind: "keywords",
        modelNode: model.node,
        baseNodes: [],
        options: keywords.map((a) => ({ name: a.name as string, node: a.node, valueNode: a.valueNode, kind: "value" })),
      });
    }
    for (const statement of bodyStatements(model.node)) {
      if (!statement.is("class_definition") || statement.field("name")?.text() !== "Config") continue;
      out.push({
        node: statement,
        kind: "class",
        modelNode: model.node,
        baseNodes: namedChildren(statement.field("superclasses")),
        options: configOptions(statement),
      });
    }
  }
  return out;
}

/** The options a Config class (or any class used as one) sets. */
export function configOptions(cls: SgNode): ConfigOption[] {
  const options: ConfigOption[] = [];
  for (const statement of bodyStatements(cls)) {
    const assignment = assignmentOf(statement);
    const left = assignment?.field("left");
    if (assignment && left?.is("identifier") && assignment.field("right")) {
      options.push({ name: left.text(), node: statement, valueNode: assignment.field("right") as SgNode, kind: "value" });
    } else if (statement.is("function_definition")) {
      const outer = statement.parent()?.is("decorated_definition") ? statement.parent() as SgNode : statement;
      options.push({ name: statement.field("name")?.text() ?? "", node: outer, valueNode: statement, kind: "method" });
    }
  }
  return options;
}

/** A Config option's literal value (`True`, `"forbid"`, `Extra.forbid` as `"forbid"`); undefined when not literal. */
export function optionValue(option: ConfigOption): unknown {
  if (option.kind !== "value") return undefined;
  const api = apiOf(option.valueNode);
  if (api?.name.startsWith("Extra.")) return api.name.slice("Extra.".length);
  return staticValue(option.valueNode);
}

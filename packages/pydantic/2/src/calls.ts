// Calls of Pydantic functions, and the model API used on model classes and
// instances: `.dict()`, `User.parse_obj(...)`, `user.__fields_set__`.

import { type SgNode } from "codemod/ast-grep";
import { symbols, types } from "codemod/semantic";

import { findApiUses } from "./bindings.ts";
import { classOfName, modelOf, type Model } from "./models.ts";
import { enclosing, outerOf, strip } from "./syntax.ts";

export interface ApiCall {
  /** The `call`. */
  node: SgNode;
  /** The callee: an identifier or attribute chain. */
  calleeNode: SgNode;
  module: string;
  /** The export called: `Field`, `constr`, `parse_obj_as`, `create_model`... */
  name: string;
}

/** Every call under `node` whose callee is a Pydantic export (optionally only those in `names`). */
export function findCalls(node: SgNode, names?: readonly string[]): ApiCall[] {
  const out: ApiCall[] = [];
  for (const use of findApiUses(node)) {
    if (names && !names.includes(use.name)) continue;
    const call = use.node.parent();
    if (!call?.is("call") || call.field("function")?.range().start.index !== use.node.range().start.index) continue;
    out.push({ node: call, calleeNode: use.node, module: use.module, name: use.name });
  }
  return out;
}

/** Pydantic 2's model API on classes (the deprecated Pydantic 1 names included). */
export const CLASS_API = [
  "model_validate", "model_validate_json", "model_validate_strings", "model_construct", "model_json_schema",
  "model_rebuild", "model_parametrized_name", "model_fields", "model_computed_fields", "model_config",
  "parse_obj", "parse_raw", "parse_file", "from_orm", "schema", "schema_json", "construct", "validate",
  "update_forward_refs", "__fields__",
] as const;

/** Pydantic 2's model API on instances (the deprecated Pydantic 1 names included). */
export const INSTANCE_API = [
  "model_dump", "model_dump_json", "model_copy", "model_fields_set", "model_extra", "model_post_init",
  "model_fields", "model_computed_fields", "model_config",
  "dict", "json", "copy", "__fields_set__", "__fields__", "_iter",
] as const;

/** The deprecated names and what replaces each. */
export const DEPRECATED_API: Record<string, string> = {
  parse_obj: "model_validate", parse_raw: "model_validate_json", parse_file: "model_validate_json",
  from_orm: "model_validate", schema: "model_json_schema", schema_json: "model_json_schema",
  construct: "model_construct", validate: "model_validate", update_forward_refs: "model_rebuild",
  __fields__: "model_fields", dict: "model_dump", json: "model_dump_json", copy: "model_copy",
  __fields_set__: "model_fields_set", _iter: "model_dump",
};

const API = new Set<string>([...CLASS_API, ...INSTANCE_API]);
const DISTINCTIVE = new Set<string>([
  ...CLASS_API.filter((n) => n.startsWith("model_")), ...INSTANCE_API.filter((n) => n.startsWith("model_")),
  "parse_obj", "parse_raw", "parse_file", "from_orm", "schema_json", "update_forward_refs", "__fields__", "__fields_set__",
]);

/** Methods that return an instance of the model they are called on. */
const RETURNS_INSTANCE = new Set([
  "model_validate", "model_validate_json", "model_validate_strings", "model_construct", "model_copy",
  "parse_obj", "parse_raw", "parse_file", "from_orm", "construct", "validate", "copy",
]);

export interface ModelCall {
  /** The `call`, or the `attribute` when it is read without a call (`User.__fields__`). */
  node: SgNode;
  /** `model_dump`, `model_validate`, `dict`, `__fields__`... */
  method: string;
  /** Whether it is one of the deprecated Pydantic 1 names. */
  deprecated: boolean;
  /** The `attribute` node (`user.dict`). */
  attributeNode: SgNode;
  receiverNode: SgNode;
  /** Whether it is called. */
  called: boolean;
  /** `class` when the receiver is the model class (or `cls`), `instance` for an instance (or `self`). */
  receiver: "class" | "instance";
  /** The model class. */
  modelNode: SgNode;
}

export interface UnresolvedModelCall {
  node: SgNode;
  method: string;
  receiverNode: SgNode;
}

/**
 * The model API used under `node` on receivers that are models: the model
 * class itself, `cls`/`self` inside a model, an instance the model makes
 * (`User(...)`, `User.model_validate(...)`), or a value whose type is a model
 * (from the type checker).
 */
export function findModelCalls(node: SgNode): ModelCall[] {
  return scan(node).resolved;
}

/**
 * Uses of the model API's more distinctive names (`model_validate`, `parse_obj`,
 * `__fields__`...) whose receiver could not be shown to be a model. A
 * migration lists these rather than rewrite them.
 */
export function findUnresolvedModelCalls(node: SgNode): UnresolvedModelCall[] {
  return scan(node).unresolved;
}

function scan(node: SgNode): { resolved: ModelCall[]; unresolved: UnresolvedModelCall[] } {
  const resolved: ModelCall[] = [];
  const unresolved: UnresolvedModelCall[] = [];
  for (const attribute of node.findAll({ rule: { kind: "attribute" } })) {
    const method = attribute.field("attribute")?.text() ?? "";
    if (!API.has(method)) continue;
    const receiverNode = attribute.field("object");
    if (!receiverNode) continue;
    // `user.dict = ...` and `del user.x` are not uses of the API.
    const parent = attribute.parent();
    if (parent?.is("assignment") && parent.field("left")?.range().start.index === attribute.range().start.index) continue;
    const called = !!parent?.is("call") && parent.field("function")?.range().start.index === attribute.range().start.index;
    const target = receiverModel(receiverNode);
    if (!target) {
      if (DISTINCTIVE.has(method)) unresolved.push({ node: called ? parent as SgNode : attribute, method, receiverNode });
      continue;
    }
    const allowed = target.receiver === "class" ? (CLASS_API as readonly string[]).includes(method) : (INSTANCE_API as readonly string[]).includes(method);
    if (!allowed) continue;
    resolved.push({
      node: called ? parent as SgNode : attribute,
      method,
      deprecated: method in DEPRECATED_API,
      attributeNode: attribute,
      receiverNode,
      called,
      receiver: target.receiver,
      modelNode: target.model.node,
    });
  }
  return { resolved, unresolved };
}

/** The model a receiver is (class) or is an instance of; null when it can't be shown. */
export function receiverModel(receiver: SgNode | null | undefined, depth = 0): { model: Model; receiver: "class" | "instance" } | null {
  const r = strip(receiver);
  if (!r || depth > 4) return null;
  if (r.is("identifier") && (r.text() === "self" || r.text() === "cls")) {
    const fn = enclosing(r, "function_definition");
    const cls = fn ? outerOf(fn).parent()?.parent() : null;
    const model = cls?.is("class_definition") ? modelOf(cls) : null;
    if (model) return { model, receiver: r.text() === "cls" || isClassMethod(fn as SgNode) ? "class" : "instance" };
  }
  const cls = classOfName(r);
  if (cls) {
    const model = modelOf(cls);
    return model ? { model, receiver: "class" } : null;
  }
  if (r.is("call")) {
    const callee = strip(r.field("function"));
    const constructed = classOfName(callee);
    if (constructed) {
      const model = modelOf(constructed);
      if (model) return { model, receiver: "instance" };
    }
    if (callee?.is("attribute") && RETURNS_INSTANCE.has(callee.field("attribute")?.text() ?? "")) {
      const inner = receiverModel(callee.field("object"), depth + 1);
      if (inner) return { model: inner.model, receiver: "instance" };
    }
  }
  return byType(r) ?? byAssignment(r, depth);
}

/** A name assigned once from something that resolves (`u = User.parse_obj(d)`). */
function byAssignment(r: SgNode, depth: number): { model: Model; receiver: "class" | "instance" } | null {
  if (!r.is("identifier")) return null;
  const defined = symbols("python").definition.get(r)?.[0]?.node;
  const assignment = defined?.parent();
  if (!assignment?.is("assignment") || assignment.field("left")?.range().start.index !== defined?.range().start.index) return null;
  return receiverModel(assignment.field("right"), depth + 1);
}

function isClassMethod(fn: SgNode): boolean {
  const parent = fn.parent();
  if (!parent?.is("decorated_definition")) return false;
  return parent.children().some((d) => d.is("decorator") && /^@\s*classmethod\b/.test(d.text()));
}

function byType(r: SgNode): { model: Model; receiver: "class" | "instance" } | null {
  let type: string | undefined;
  try {
    type = types("python").typeOf.get(r);
  } catch {
    return null;
  }
  if (!type) return null;
  let text = type.replace(/\s+/g, "");
  let receiver: "class" | "instance" = "instance";
  const cls = /^(?:typing\.)?[Tt]ype\[(.*)\]$/.exec(text);
  if (cls) {
    text = cls[1];
    receiver = "class";
  }
  text = text.replace(/\|None$/, "").replace(/^None\|/, "").replace(/^Optional\[(.*)\]$/, "$1");
  if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(text)) return null;
  const name = text.split(".").pop() as string;
  const found = classNamed(r, name);
  if (!found) return null;
  const model = modelOf(found);
  return model ? { model, receiver } : null;
}

/** A class named `name` in `node`'s file, or in a workspace file it imports (two levels deep). */
function classNamed(node: SgNode, name: string): SgNode | null {
  const start = node.getRoot().root();
  const seen = new Set<string>();
  let level: SgNode[] = [start];
  for (let depth = 0; depth < 3 && level.length; depth++) {
    const next: SgNode[] = [];
    for (const root of level) {
      const file = root.getRoot().filename();
      if (seen.has(file)) continue;
      seen.add(file);
      const match = root.findAll({ rule: { kind: "class_definition" } }).find((c) => c.field("name")?.text() === name);
      if (match) return match;
      for (const edge of symbols("python").imports.get(root) ?? []) next.push(edge.node);
    }
    level = next;
  }
  return null;
}


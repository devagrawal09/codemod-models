// Constrained types (`constr(...)`, `class Slug(ConstrainedStr)`), the
// special types Pydantic 1 exports, and custom types that hook into
// validation with `__get_validators__`.

import type { SgNode } from "codemod/ast-grep";

import { apiNamed, findApiUses } from "./bindings.ts";
import { findCalls } from "./calls.ts";
import { argumentsOf, assignmentOf, bodyStatements, namedChildren, type Argument } from "./syntax.ts";

export const CONSTRAINED_FACTORIES = ["constr", "conint", "confloat", "condecimal", "conlist", "conset", "confrozenset", "conbytes", "condate"] as const;
export const CONSTRAINED_CLASSES = [
  "ConstrainedStr", "ConstrainedInt", "ConstrainedFloat", "ConstrainedDecimal", "ConstrainedList",
  "ConstrainedSet", "ConstrainedFrozenSet", "ConstrainedBytes", "ConstrainedDate",
] as const;

export interface Constraint {
  name: string;
  /** The keyword argument or class-body statement. */
  node: SgNode;
  valueNode: SgNode;
}

export interface ConstrainedType {
  /** The `constr(...)` call, or the `class_definition` that subclasses a Constrained* class. */
  node: SgNode;
  kind: "call" | "class";
  /** `constr`, `conlist`, `ConstrainedStr`... */
  factory: string;
  /** The item type of `conlist`/`conset`/`confrozenset` (positional or `item_type=`); the class's `item_type`. */
  itemTypeNode: SgNode | null;
  /** The constraints, as keywords or class attributes, in order (`item_type` left out). */
  constraints: Constraint[];
}

/** Every constrained type under `node`: factory calls and subclasses of the Constrained* classes. */
export function findConstrainedTypes(node: SgNode): ConstrainedType[] {
  const out: ConstrainedType[] = [];
  for (const call of findCalls(node, CONSTRAINED_FACTORIES)) {
    const args: Argument[] = argumentsOf(call.node);
    const item = args.find((a) => a.name === "item_type") ?? args.find((a) => a.name === null);
    out.push({
      node: call.node,
      kind: "call",
      factory: call.name,
      itemTypeNode: item?.valueNode ?? null,
      constraints: args.filter((a) => a.name && a.name !== "item_type").map((a) => ({ name: a.name as string, node: a.node, valueNode: a.valueNode })),
    });
  }
  const classes = node.is("class_definition") ? [node] : node.findAll({ rule: { kind: "class_definition" } });
  for (const cls of classes) {
    const base = namedChildren(cls.field("superclasses")).find((b) => apiNamed(b, CONSTRAINED_CLASSES));
    if (!base) continue;
    const constraints: Constraint[] = [];
    let itemTypeNode: SgNode | null = null;
    for (const statement of bodyStatements(cls)) {
      const assignment = assignmentOf(statement);
      const left = assignment?.field("left");
      const right = assignment?.field("right");
      if (!left?.is("identifier") || !right) continue;
      if (left.text() === "item_type") itemTypeNode = right;
      else constraints.push({ name: left.text(), node: statement, valueNode: right });
    }
    out.push({ node: cls, kind: "class", factory: apiNamed(base, CONSTRAINED_CLASSES) as string, itemTypeNode, constraints });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Pydantic 1's own types: strict and constrained scalars, networks, secrets, files, Json, Color... */
export const TYPE_NAMES = new Set([
  "StrictStr", "StrictInt", "StrictFloat", "StrictBool", "StrictBytes", "PositiveInt", "NegativeInt", "NonNegativeInt",
  "NonPositiveInt", "PositiveFloat", "NegativeFloat", "NonNegativeFloat", "NonPositiveFloat", "FiniteFloat",
  "EmailStr", "NameEmail", "AnyUrl", "AnyHttpUrl", "HttpUrl", "FileUrl", "PostgresDsn", "CockroachDsn", "AmqpDsn",
  "RedisDsn", "MongoDsn", "KafkaDsn", "stricturl", "IPvAnyAddress", "IPvAnyInterface", "IPvAnyNetwork",
  "SecretStr", "SecretBytes", "Json", "JsonWrapper", "UUID1", "UUID3", "UUID4", "UUID5", "FilePath", "DirectoryPath",
  "PyObject", "Color", "PaymentCardNumber", "PaymentCardBrand", "ByteSize", "PastDate", "FutureDate",
  "ConstrainedStr", "ConstrainedInt", "ConstrainedFloat", "ConstrainedDecimal", "ConstrainedList", "ConstrainedSet",
  "ConstrainedFrozenSet", "ConstrainedBytes", "ConstrainedDate",
]);

export interface TypeUse {
  /** The identifier or attribute naming the type. */
  node: SgNode;
  module: string;
  name: string;
}

/** Every use under `node` of one of Pydantic 1's own types (outside imports). */
export function findTypeUses(node: SgNode): TypeUse[] {
  return findApiUses(node).filter((u) => TYPE_NAMES.has(u.name));
}

export interface CustomType {
  /** The `class_definition`. */
  node: SgNode;
  nameNode: SgNode;
  name: string;
  /** `__get_validators__`, `__modify_schema__`. */
  hooks: string[];
  /** The hook methods (their `function_definition`s). */
  hookNodes: SgNode[];
}

const HOOKS = new Set(["__get_validators__", "__modify_schema__"]);

/** Every class under `node` that hooks into Pydantic 1 validation or schema with `__get_validators__`/`__modify_schema__`. */
export function findCustomTypes(node: SgNode): CustomType[] {
  const classes = node.is("class_definition") ? [node] : node.findAll({ rule: { kind: "class_definition" } });
  const out: CustomType[] = [];
  for (const cls of classes) {
    const hookNodes = bodyStatements(cls).filter((s) => s.is("function_definition") && HOOKS.has(s.field("name")?.text() ?? ""));
    const nameNode = cls.field("name");
    if (!hookNodes.length || !nameNode) continue;
    out.push({ node: cls, nameNode, name: nameNode.text(), hooks: hookNodes.map((h) => h.field("name")?.text() ?? ""), hookNodes });
  }
  return out;
}

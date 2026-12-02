// Constrained types (`constr(...)` and `Annotated[str, StringConstraints(...)]`),
// the special types Pydantic 2 exports, `TypeAdapter`s, and custom types that
// hook into validation with `__get_pydantic_core_schema__` (or the deprecated
// `__get_validators__`).

import type { SgNode } from "codemod/ast-grep";

import { apiNamed, findApiUses } from "./bindings.ts";
import { findCalls } from "./calls.ts";
import { annotatedMetadata } from "./models.ts";
import { argumentsOf, bodyStatements, keywordOf, namedChildren, positionalOf, type Argument } from "./syntax.ts";

export const CONSTRAINED_FACTORIES = ["constr", "conint", "confloat", "condecimal", "conlist", "conset", "confrozenset", "conbytes", "condate"] as const;

export interface Constraint {
  name: string;
  /** The keyword argument. */
  node: SgNode;
  valueNode: SgNode;
}

export interface ConstrainedType {
  /** The `constr(...)` call, or the `Annotated[...]` whose metadata constrains it. */
  node: SgNode;
  /** `call` for `con*()`, `annotated` for `Annotated[T, StringConstraints(...)]` or `Field(...)` constraints. */
  kind: "call" | "annotated";
  /** `constr`, `conlist`..., or `StringConstraints`/`Field` for an annotated one. */
  factory: string;
  /** `Annotated`'s type, or `conlist`'s item type. */
  itemTypeNode: SgNode | null;
  constraints: Constraint[];
}

/** Keywords of `Field()` that constrain a value rather than describe a field. */
const FIELD_CONSTRAINTS = new Set([
  "gt", "ge", "lt", "le", "multiple_of", "min_length", "max_length", "pattern", "strict", "allow_inf_nan",
  "max_digits", "decimal_places", "union_mode",
]);

/** Every constrained type under `node`: `con*()` calls, and `Annotated[...]` with `StringConstraints(...)` or `Field(...)` constraints. */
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
  for (const annotation of node.findAll({ rule: { any: [{ kind: "generic_type" }, { kind: "subscript" }] } })) {
    const metadata = annotatedMetadata(annotation);
    for (const meta of metadata) {
      if (!meta.is("call")) continue;
      const api = apiNamed(meta.field("function"), ["StringConstraints", "Field"]);
      if (!api) continue;
      const constraints = argumentsOf(meta)
        .filter((a) => a.name && (api === "StringConstraints" || FIELD_CONSTRAINTS.has(a.name)))
        .map((a) => ({ name: a.name as string, node: a.node, valueNode: a.valueNode }));
      if (!constraints.length) continue;
      const params = annotation.is("subscript") ? namedChildren(annotation).slice(1) : namedChildren(namedChildren(annotation)[1]);
      out.push({ node: annotation, kind: "annotated", factory: api, itemTypeNode: params[0] ?? null, constraints });
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Pydantic 2's own types: strict and constrained scalars, networks, secrets, files, Json, ImportString... */
export const TYPE_NAMES = new Set([
  "StrictStr", "StrictInt", "StrictFloat", "StrictBool", "StrictBytes", "PositiveInt", "NegativeInt", "NonNegativeInt",
  "NonPositiveInt", "PositiveFloat", "NegativeFloat", "NonNegativeFloat", "NonPositiveFloat", "FiniteFloat",
  "EmailStr", "NameEmail", "AnyUrl", "AnyHttpUrl", "HttpUrl", "FileUrl", "FtpUrl", "WebsocketUrl", "AnyWebsocketUrl",
  "PostgresDsn", "CockroachDsn", "AmqpDsn", "RedisDsn", "MongoDsn", "KafkaDsn", "NatsDsn", "MySQLDsn", "MariaDBDsn",
  "ClickHouseDsn", "SnowflakeDsn", "IPvAnyAddress", "IPvAnyInterface", "IPvAnyNetwork", "SecretStr", "SecretBytes",
  "Json", "JsonValue", "UUID1", "UUID3", "UUID4", "UUID5", "UUID6", "UUID7", "UUID8", "FilePath", "DirectoryPath",
  "NewPath", "SocketPath", "ImportString", "ByteSize", "PastDate", "FutureDate", "PastDatetime", "FutureDatetime",
  "AwareDatetime", "NaiveDatetime", "Base64Str", "Base64Bytes", "Base64UrlStr", "Base64UrlBytes", "StringConstraints",
  "Strict", "AllowInfNan", "Tag", "Discriminator", "OnErrorOmit", "SkipValidation", "InstanceOf", "PaymentCardNumber",
]);

export interface TypeUse {
  /** The identifier or attribute naming the type. */
  node: SgNode;
  module: string;
  name: string;
}

/** Every use under `node` of one of Pydantic 2's own types (outside imports). */
export function findTypeUses(node: SgNode): TypeUse[] {
  return findApiUses(node).filter((u) => TYPE_NAMES.has(u.name));
}

export interface TypeAdapter {
  /** The `TypeAdapter(T)` call. */
  node: SgNode;
  /** `T`. */
  typeNode: SgNode | null;
  /** The name it is assigned to (`UserList = TypeAdapter(...)`), or null. */
  nameNode: SgNode | null;
  /** `config=`. */
  configNode: SgNode | null;
}

/** Every `TypeAdapter(...)` under `node`. */
export function findTypeAdapters(node: SgNode): TypeAdapter[] {
  return findCalls(node, ["TypeAdapter"]).map((call) => {
    const parent = call.node.parent();
    const nameNode = parent?.is("assignment") && parent.field("right")?.range().start.index === call.node.range().start.index ? parent.field("left") : null;
    return { node: call.node, typeNode: positionalOf(call.node)[0] ?? keywordOf(call.node, "type"), nameNode, configNode: keywordOf(call.node, "config") };
  });
}

export interface CustomType {
  /** The `class_definition`. */
  node: SgNode;
  nameNode: SgNode;
  name: string;
  /** `__get_pydantic_core_schema__`, `__get_pydantic_json_schema__`, or the deprecated `__get_validators__`, `__modify_schema__`. */
  hooks: string[];
  hookNodes: SgNode[];
  /** Whether it uses only the deprecated hooks. */
  deprecated: boolean;
}

const HOOKS = new Set(["__get_pydantic_core_schema__", "__get_pydantic_json_schema__", "__get_validators__", "__modify_schema__"]);
const DEPRECATED_HOOKS = new Set(["__get_validators__", "__modify_schema__"]);

/** Every class under `node` that hooks into Pydantic validation or schema generation. */
export function findCustomTypes(node: SgNode): CustomType[] {
  const classes = node.is("class_definition") ? [node] : node.findAll({ rule: { kind: "class_definition" } });
  const out: CustomType[] = [];
  for (const cls of classes) {
    const hookNodes = bodyStatements(cls).filter((s) => s.is("function_definition") && HOOKS.has(s.field("name")?.text() ?? ""));
    const nameNode = cls.field("name");
    if (!hookNodes.length || !nameNode) continue;
    const hooks = hookNodes.map((h) => h.field("name")?.text() ?? "");
    out.push({ node: cls, nameNode, name: nameNode.text(), hooks, hookNodes, deprecated: hooks.every((h) => DEPRECATED_HOOKS.has(h)) });
  }
  return out;
}


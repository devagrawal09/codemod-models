import type { SgNode } from "codemod/ast-grep";

import { apiOf, namedChildren, strip } from "./bindings.ts";
import { constValueOf, propertyKey } from "./values.ts";

/** Zod 3's schema factories, as `apiOf` names them. */
export const FACTORIES = new Set([
  "any", "array", "bigint", "boolean", "custom", "date", "discriminatedUnion", "effect", "enum",
  "function", "instanceof", "intersection", "lazy", "literal", "map", "nan", "nativeEnum", "never",
  "null", "nullable", "number", "object", "oboolean", "onumber", "optional", "ostring", "pipeline",
  "preprocess", "promise", "record", "set", "strictObject", "string", "symbol", "transformer",
  "tuple", "undefined", "union", "unknown", "void",
  "coerce.string", "coerce.number", "coerce.boolean", "coerce.bigint", "coerce.date",
]);

/** Factories whose first argument is the schema they wrap. */
const WRAPPERS = new Set(["optional", "nullable", "promise", "effect", "transformer"]);

/**
 * Where each factory takes its params object (`{ message, required_error,
 * invalid_type_error, errorMap, description }`): the argument index.
 */
export const PARAMS_INDEX: Record<string, number> = {
  any: 0, bigint: 0, boolean: 0, date: 0, nan: 0, never: 0, null: 0, number: 0, string: 0,
  symbol: 0, undefined: 0, unknown: 0, void: 0, ostring: 0, onumber: 0, oboolean: 0,
  "coerce.string": 0, "coerce.number": 0, "coerce.boolean": 0, "coerce.bigint": 0, "coerce.date": 0,
  array: 1, enum: 1, nativeEnum: 1, literal: 1, object: 1, strictObject: 1, union: 1, tuple: 1,
  set: 1, lazy: 1, promise: 1, optional: 1, nullable: 1, custom: 1, instanceof: 1, effect: 2,
  discriminatedUnion: 2, intersection: 2, map: 2, preprocess: 2, transformer: 2, function: 2,
};

export interface SchemaMethod {
  /** `min`, `optional`, `refine`... */
  name: string;
  /** The call, from the chain's start through this method. */
  node: SgNode;
  nameNode: SgNode;
  argumentNodes: SgNode[];
}

/**
 * A Zod schema expression: a factory call and the methods chained on it.
 * When the chain continues a named schema (`User.extend({...})`), the
 * factory and its methods come from the name's `const`, and `baseNode` is
 * the name.
 */
export interface Schema {
  /** The whole expression. */
  node: SgNode;
  /** The factory: `string`, `object`, `coerce.number`... */
  type: string;
  /** The factory call, `z.string({...})`. */
  factoryNode: SgNode;
  /** The factory's callee, `z.string`. */
  calleeNode: SgNode;
  argumentNodes: SgNode[];
  /** Methods in call order, the named schema's first. */
  methods: SchemaMethod[];
  /** The name this chain continues, or null. */
  baseNode: SgNode | null;
  /** The schema a wrapper factory takes (`z.optional(X)`, `z.lazy(() => X)`), or null. */
  innerNode: SgNode | null;
  optional: boolean;
  nullable: boolean;
}

const MAX_HOPS = 25;

/** The Zod factory a callee names (`z.string` → `string`), or null. */
export function factoryOf(callee: SgNode | null | undefined): string | null {
  const node = strip(callee);
  if (!node || !(node.is("member_expression") || node.is("identifier"))) return null;
  // Cheap filter before resolving: the last name must be a factory's.
  const last = node.is("member_expression") ? node.field("property")?.text() : node.text();
  if (!last || !(LAST_NAMES.has(last) || (node.is("identifier") && aliasesIn(node).has(last)))) return null;
  const api = apiOf(node);
  return api && FACTORIES.has(api.name) ? api.name : null;
}

const LAST_NAMES = new Set([...FACTORIES].map((name) => name.split(".").pop()!));

const aliases = new Map<string, Set<string>>();

/** Local names a file gives its named imports under another name (`string as text`). */
function aliasesIn(node: SgNode): Set<string> {
  const root = node.getRoot();
  const file = root.filename();
  let found = aliases.get(file);
  if (!found) {
    found = new Set();
    for (const specifier of root.root().findAll({ rule: { kind: "import_specifier" } })) {
      const alias = specifier.field("alias")?.text();
      if (alias) found.add(alias);
    }
    aliases.set(file, found);
  }
  return found;
}

/**
 * The schema `expr` is: a factory call with methods chained on it, or a
 * `const` holding one (through imports). `expr` may be any call along the
 * chain; the record covers the chain up to it. Null for anything else.
 */
export function schemaOf(expr: SgNode | null | undefined, hops = 0): Schema | null {
  const node = strip(expr);
  if (!node || hops > MAX_HOPS) return null;
  if (node.is("identifier")) {
    const value = constValueOf(node);
    return value ? schemaOf(value, hops + 1) : null;
  }
  if (!node.is("call_expression")) return null;

  const methods: SchemaMethod[] = [];
  let current: SgNode | null = node;
  while (current?.is("call_expression")) {
    const callee = current.field("function");
    const factory = factoryOf(callee);
    if (factory) return record(node, current, factory, methods, null);
    if (!callee?.is("member_expression")) return null;
    const nameNode = callee.field("property");
    if (!nameNode) return null;
    methods.unshift({ name: nameNode.text(), node: current, nameNode, argumentNodes: argsOf(current) });
    current = strip(callee.field("object"));
  }
  if (!current?.is("identifier") || !methods.length) return null;
  const base = schemaOf(current, hops + 1);
  if (!base) return null;
  return record(node, base.factoryNode, base.type, [...base.methods, ...methods], current);
}

function record(node: SgNode, factoryNode: SgNode, type: string, methods: SchemaMethod[], baseNode: SgNode | null): Schema {
  const argumentNodes = argsOf(factoryNode);
  const names = methods.map((m) => m.name);
  let innerNode: SgNode | null = null;
  if (WRAPPERS.has(type)) innerNode = argumentNodes[0] ?? null;
  if (type === "lazy") {
    const fn = strip(argumentNodes[0]);
    const body = fn?.is("arrow_function") ? strip(fn.field("body")) : null;
    innerNode = body && !body.is("statement_block") ? body : null;
  }
  return {
    node,
    type,
    factoryNode,
    calleeNode: factoryNode.field("function")!,
    argumentNodes,
    methods,
    baseNode,
    innerNode,
    optional: ["optional", "ostring", "onumber", "oboolean"].includes(type) || names.includes("optional") ||
      names.includes("nullish"),
    nullable: type === "nullable" || names.includes("nullable") || names.includes("nullish"),
  };
}

export function argsOf(call: SgNode | null | undefined): SgNode[] {
  return namedChildren(call?.field("arguments"));
}

/**
 * Every schema written under `node`: one record per chain (the outermost
 * call of each), nested schemas included, in source order. A chain that
 * continues a named schema (`User.extend({...})`) counts, with `baseNode`.
 */
export function findSchemas(node: SgNode): Schema[] {
  const seen = new Set<string>();
  const out: Schema[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    if (!factoryOf(call.field("function")) && !continuesName(call)) continue;
    const top = chainTop(call);
    const key = `${top.range().start.index}:${top.range().end.index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const schema = schemaOf(top);
    if (schema) out.push(schema);
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Methods that return a schema, for finding chains that continue a named schema. */
const SCHEMA_METHODS = new Set([
  "and", "array", "brand", "catch", "catchall", "default", "describe", "extend", "keyof", "merge",
  "nonstrict", "nullable", "nullish", "omit", "optional", "or", "partial", "passthrough", "pick",
  "pipe", "readonly", "refine", "required", "strict", "strip", "superRefine", "transform", "deepPartial",
  "min", "max", "length", "nonempty", "element", "rest", "args", "returns", "exclude", "extract",
]);

/** `User.extend(...)`: a schema method called on a name. */
function continuesName(call: SgNode): boolean {
  const callee = call.field("function");
  if (!callee?.is("member_expression") || !SCHEMA_METHODS.has(callee.field("property")?.text() ?? "")) return false;
  return strip(callee.field("object"))?.is("identifier") === true;
}

/** The outermost call of the method chain `call` starts. */
export function chainTop(call: SgNode): SgNode {
  let current = call;
  for (;;) {
    const member = current.parent();
    const outer = member?.parent();
    if (member?.is("member_expression") && member.field("object")?.equals(current) && outer?.is("call_expression") &&
      outer.field("function")?.equals(member)) {
      current = outer;
    } else return current;
  }
}

export interface ShapeField {
  /** The `key: value` pair (or shorthand property). */
  node: SgNode;
  key: string;
  keyNode: SgNode;
  valueNode: SgNode;
  /** The field's schema, or null when the value isn't one this model reads. */
  schema: Schema | null;
}

export interface Shape {
  /** The object schema. */
  node: SgNode;
  fields: ShapeField[];
  /**
   * False when the shape has parts this model can't list: a spread or
   * computed key it can't read, a `.merge`/`.extend` argument that isn't a
   * known schema or literal, or a `.pick`/`.omit` mask it can't read.
   */
  exact: boolean;
}

/**
 * The fields of an object schema: the factory's shape, then `.extend({...})`
 * and `.merge(other)` additions, with `.pick`/`.omit` masks applied.
 * Null when `schema` isn't an object schema.
 */
export function shapeOf(schema: Schema | null): Shape | null {
  if (!schema || !["object", "strictObject"].includes(schema.type)) return null;
  let fields = new Map<string, ShapeField>();
  let exact = addFields(fields, schema.argumentNodes[0]);
  for (const method of schema.methods) {
    const argument = method.argumentNodes[0];
    if (method.name === "extend") exact = addFields(fields, argument) && exact;
    else if (method.name === "merge") {
      const other = shapeOf(schemaOf(argument));
      if (!other) exact = false;
      else {
        for (const field of other.fields) fields.set(field.key, field);
        exact = other.exact && exact;
      }
    } else if (method.name === "pick" || method.name === "omit") {
      const keys = maskKeys(argument);
      if (!keys) {
        exact = false;
        continue;
      }
      const keep = (key: string) => (method.name === "pick" ? keys.includes(key) : !keys.includes(key));
      fields = new Map([...fields].filter(([key]) => keep(key)));
    }
  }
  return { node: schema.node, fields: [...fields.values()], exact };
}

function addFields(fields: Map<string, ShapeField>, argument: SgNode | undefined): boolean {
  let object = strip(argument);
  if (object?.is("identifier")) object = strip(constValueOf(object));
  if (!object?.is("object")) return false;
  let exact = true;
  for (const entry of namedChildren(object)) {
    if (entry.is("pair")) {
      const keyNode = entry.field("key")!;
      const key = propertyKey(keyNode);
      const valueNode = entry.field("value")!;
      if (key === null) exact = false;
      else fields.set(key, { node: entry, key, keyNode, valueNode, schema: schemaOf(valueNode) });
    } else if (entry.is("shorthand_property_identifier")) {
      fields.set(entry.text(), { node: entry, key: entry.text(), keyNode: entry, valueNode: entry, schema: schemaOf(entry) });
    } else if (entry.is("spread_element")) {
      const spread = strip(namedChildren(entry)[0]);
      // `...Other.shape`
      if (spread?.is("member_expression") && spread.field("property")?.text() === "shape") {
        const other = shapeOf(schemaOf(spread.field("object")));
        if (other) {
          for (const field of other.fields) fields.set(field.key, field);
          exact = other.exact && exact;
          continue;
        }
      }
      exact = addFields(fields, spread ?? undefined) && exact;
    } else exact = false;
  }
  return exact;
}

function maskKeys(argument: SgNode | undefined): string[] | null {
  const object = strip(argument);
  if (!object?.is("object")) return null;
  const keys: string[] = [];
  for (const entry of namedChildren(object)) {
    if (!entry.is("pair")) return null;
    const key = propertyKey(entry.field("key"));
    if (key === null || entry.field("value")?.text() !== "true") return null;
    keys.push(key);
  }
  return keys;
}

export interface MethodCall {
  /** The call. */
  node: SgNode;
  name: string;
  nameNode: SgNode;
  /** The schema expression the method is called on. */
  receiverNode: SgNode;
  argumentNodes: SgNode[];
  /** The receiver's schema. */
  schema: Schema;
}

/**
 * Every call of a schema method under `node` (all methods, or those in
 * `names`), on a chain or on a `const` that holds a schema.
 */
export function findMethodCalls(node: SgNode, names?: readonly string[]): MethodCall[] {
  const out: MethodCall[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee?.is("member_expression")) continue;
    const nameNode = callee.field("property");
    if (!nameNode || (names && !names.includes(nameNode.text()))) continue;
    const receiverNode = callee.field("object")!;
    const schema = schemaOf(receiverNode);
    if (!schema) continue;
    out.push({ node: call, name: nameNode.text(), nameNode, receiverNode, argumentNodes: argsOf(call), schema });
  }
  return out;
}

export interface Parse {
  node: SgNode;
  /** `parse`, `safeParse`, `parseAsync`, `safeParseAsync` or `spa`. */
  method: string;
  schema: Schema;
  inputNode: SgNode | null;
  safe: boolean;
  async: boolean;
}

const PARSE_METHODS = ["parse", "safeParse", "parseAsync", "safeParseAsync", "spa"];

/** Every parse of a schema under `node`. */
export function findParses(node: SgNode): Parse[] {
  return findMethodCalls(node, PARSE_METHODS).map((call) => ({
    node: call.node,
    method: call.name,
    schema: call.schema,
    inputNode: call.argumentNodes[0] ?? null,
    safe: call.name.startsWith("safe") || call.name === "spa",
    async: call.name.endsWith("Async") || call.name === "spa",
  }));
}

/** True when `node` is a Zod schema expression or a `const` holding one. */
export function isSchema(node: SgNode | null | undefined): boolean {
  return schemaOf(node) !== null;
}

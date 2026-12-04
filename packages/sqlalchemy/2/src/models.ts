// Declarative mapping: bases, mapped classes, their columns and relationships.
import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { apiOf, calleeOf, isApi } from "./bindings.ts";
import {
  annotationCore,
  argsOf,
  assignmentOf,
  boolValue,
  classStatements,
  decoratorsOf,
  fileOf,
  perFile,
  stringValue,
  superclassesOf,
  unwrap,
} from "./syntax.ts";

/** What a declarative class is. */
export type ModelKind =
  /** `class Base(DeclarativeBase)`, `@as_declarative() class Base`, or a class a `declarative_base(cls=...)` builds on. */
  | "base"
  /** A class that is mapped to a table. */
  | "mapped"
  /** A subclass of a base with `__abstract__ = True`. */
  | "abstract"
  /** A plain class whose body declares columns or relationships for the classes that inherit it. */
  | "mixin";

export interface Model {
  /** The `class_definition`. */
  node: SgNode;
  nameNode: SgNode;
  name: string;
  kind: ModelKind;
  /** `__tablename__`, or the name of the `Table` in `__table__`, else null (single-table inheritance, abstract classes). */
  tableName: string | null;
  /** The `__tablename__` string, or null. */
  tableNameNode: SgNode | null;
  /** `__table__ = Table(...)`'s call, or null. */
  tableNode: SgNode | null;
  /** `__table_args__`'s value, or null. */
  tableArgsNode: SgNode | null;
  /** The superclass expressions. */
  superclassNodes: SgNode[];
  /** Mapped with `@registry.mapped`. */
  registryMapped: boolean;
}

/** One column attribute of a declarative class. */
export interface Column {
  /** The assignment (or the `@declared_attr` function). */
  node: SgNode;
  key: string;
  nameNode: SgNode;
  /** `mapped_column`, `Column`, or null for an annotation alone (`email: Mapped[str]`). */
  api: "mapped_column" | "Column" | null;
  /** The `mapped_column(...)` or `Column(...)` call, or null for an annotation alone. */
  callNode: SgNode | null;
  /** The `T` of `Mapped[T]` (inside `Optional[...]` or `| None`), or null without a `Mapped` annotation. */
  mappedTypeNode: SgNode | null;
  /** `Mapped[Optional[T]]` or `Mapped[T | None]`: the column is nullable unless `nullable=` says otherwise. */
  optional: boolean;
  /** The column's name in the database when it is given (`Column("user_name", String)`), else null. */
  dbName: string | null;
  /** The type argument (`String(50)`, `sa.Integer`, `GUID`), or null for a column typed by its foreign key. */
  typeNode: SgNode | null;
  /** The SQLAlchemy type's name (`String`, `Integer`, `UUID`), or null for other types. */
  typeName: string | null;
  primaryKey: boolean;
  /** `nullable=` as written, else null. */
  nullable: boolean | null;
  unique: boolean;
  index: boolean;
  /** The `ForeignKey(...)` call, or null. */
  foreignKeyNode: SgNode | null;
  /** The column a `ForeignKey("users.id")` names, or null. */
  foreignKey: string | null;
  defaultNode: SgNode | null;
  serverDefaultNode: SgNode | null;
  /** The attribute's annotation (`Mapped[int]`), or null. */
  annotationNode: SgNode | null;
  /** `deferred(mapped_column(...))`, `column_property(...)`, `@declared_attr`, or null. */
  wrapper: "deferred" | "column_property" | "declared_attr" | null;
}

export interface Relationship {
  node: SgNode;
  key: string;
  nameNode: SgNode;
  /** The `relationship(...)` call. */
  callNode: SgNode;
  /** The target class's name, from the call (`"Address"`, `Address`) or the annotation (`Mapped[list["Address"]]`), or null. */
  target: string | null;
  /** `Mapped`, `WriteOnlyMapped` or `DynamicMapped` from the annotation, or null. */
  mapped: MappedKind | null;
  /** The collection the annotation names (`list`, `set`, `dict`...), or null for one object. */
  collection: string | null;
  targetNode: SgNode | null;
  backPopulates: string | null;
  /** `backref="user"` or `backref=backref("user", ...)`'s name. */
  backref: string | null;
  backrefNode: SgNode | null;
  secondaryNode: SgNode | null;
  /** `lazy=` as written ("select", "joined", "dynamic"...), else null. */
  lazy: string | null;
  uselist: boolean | null;
  cascade: string | null;
  orderByNode: SgNode | null;
  foreignKeysNode: SgNode | null;
  annotationNode: SgNode | null;
  /** Passes `**kwargs`, so options may be hidden. */
  splat: boolean;
}

export type MappedKind = "Mapped" | "WriteOnlyMapped" | "DynamicMapped";
const MAPPED_KINDS = new Set<string>(["Mapped", "WriteOnlyMapped", "DynamicMapped"]);
const BASE_CLASSES = ["DeclarativeBase", "DeclarativeBaseNoMeta"];

/** `Mapped[T]` and its kin: the kind, `T` (out of `Optional`/`| None`), whether it is optional, and a collection's name. */
export function mappedOf(annotation: SgNode | null | undefined): { kind: MappedKind; inner: SgNode | null; optional: boolean; collection: string | null; target: string | null } | null {
  if (!annotation) return null;
  let n = annotation.is("type") ? annotation.children().find((c) => c.isNamed()) ?? annotation : annotation;
  if (!n.is("generic_type") && !n.is("subscript")) return null;
  const head = n.is("subscript") ? n.field("value") : n.children()[0];
  const api = head ? apiOf(head) : null;
  const kind = api && MAPPED_KINDS.has(api.name) ? api.name as MappedKind : head && MAPPED_KINDS.has(head.text()) ? head.text() as MappedKind : null;
  if (!kind) return null;
  const param = n.is("subscript") ? n.field("subscript") : n.find({ rule: { kind: "type_parameter" } })?.children().find((c) => c.isNamed());
  if (!param) return { kind, inner: null, optional: false, collection: null, target: null };
  const raw = param.is("type") ? param.children().find((c) => c.isNamed()) ?? param : param;
  const inner = annotationCore(raw);
  const optional = inner.id() !== raw.id();
  let collection: string | null = null;
  let item: SgNode = inner;
  if (inner.is("generic_type") || inner.is("subscript")) {
    const h = inner.is("subscript") ? inner.field("value") : inner.children()[0];
    collection = h ? h.text().replace(/^typing\./, "").toLowerCase() : null;
    const p = inner.is("subscript") ? inner.field("subscript") : inner.find({ rule: { kind: "type_parameter" } })?.children().filter((c) => c.isNamed()).at(-1);
    if (p) item = p.is("type") ? p.children().find((c) => c.isNamed()) ?? p : p;
  }
  const target = stringValue(item) ?? (item.is("identifier") ? item.text() : item.is("attribute") ? item.field("attribute")!.text() : null);
  return { kind, inner, optional, collection, target };
}

const BASE_FACTORIES = ["declarative_base", "generate_base"] as const;
const COLUMN_PROPS = new Set(["deferred", "column_property"]);

/** A class or a name's declaration through workspace files: the class_definition or the assignment's value. */
function declarationOf(node: SgNode): SgNode | null {
  const n = unwrap(node);
  if (n.is("call")) return n;
  if (!n.is("identifier") && !n.is("attribute")) return null;
  let defs;
  try {
    defs = symbols("python").definition.get(n.is("attribute") ? n.field("attribute")! : n);
  } catch {
    return null;
  }
  const def = defs?.[0];
  if (!def) return null;
  const name = def.nameNode ?? def.node;
  const parent = name.parent();
  if (parent?.is("class_definition")) return parent;
  if (parent?.is("assignment") && parent.field("left")?.id() === name.id()) return parent.field("right");
  if (def.node.is("class_definition")) return def.node;
  return null;
}

function isBaseFactoryCall(node: SgNode | null): boolean {
  if (!node?.is("call")) return false;
  const fn = node.field("function");
  if (isApi(fn, "declarative_base")) return true;
  // registry().generate_base() / mapper_registry.generate_base()
  if (fn?.is("attribute") && fn.field("attribute")?.text() === "generate_base") {
    const object = unwrap(fn.field("object")!);
    if (object.is("call") && isApi(object.field("function"), "registry")) return true;
    const decl = declarationOf(object);
    return !!decl?.is("call") && isApi(decl.field("function"), "registry");
  }
  return false;
}

function isAsDeclarative(decorator: SgNode): boolean {
  const target = decorator.is("call") ? decorator.field("function") : decorator;
  if (isApi(target, "as_declarative")) return true;
  // @mapper_registry.as_declarative_base()
  return !!target?.is("attribute") && target.field("attribute")?.text() === "as_declarative_base";
}

function isRegistryMapped(decorator: SgNode): boolean {
  const target = decorator.is("call") ? decorator.field("function") : decorator;
  if (!target?.is("attribute") || target.field("attribute")?.text() !== "mapped") return false;
  const decl = declarationOf(target.field("object")!);
  return !!decl?.is("call") && isApi(decl.field("function"), "registry");
}

type Lineage = "base" | "mapped" | null;
const lineageCache = new Map<string, Lineage>();

/** Whether a superclass expression is a declarative base or a mapped class (through workspace files). */
function lineageOf(expr: SgNode, seen = new Set<string>()): Lineage {
  const decl = declarationOf(expr);
  if (!decl) return null;
  const key = `${fileOf(decl)}:${decl.range().start.index}`;
  if (lineageCache.has(key)) return lineageCache.get(key)!;
  if (seen.has(key)) return null;
  seen.add(key);
  let result: Lineage = null;
  if (decl.is("call")) result = isBaseFactoryCall(decl) ? "base" : null;
  else if (decl.is("class_definition")) {
    if (decoratorsOf(decl).some(isAsDeclarative) || superclassesOf(decl).some((s) => isApi(s, BASE_CLASSES))) result = "base";
    else if (decoratorsOf(decl).some(isRegistryMapped)) result = "mapped";
    else if (superclassesOf(decl).some((s) => lineageOf(s, seen) !== null)) result = "mapped";
  }
  lineageCache.set(key, result);
  return result;
}

function hasSqlAlchemyAttributes(cls: SgNode): boolean {
  for (const stmt of classStatements(cls)) {
    if (stmt.is("assignment")) {
      const right = stmt.field("right");
      if (right && isAttributeCall(right)) return true;
      if (mappedOf(stmt.field("type"))) return true;
    }
    if (stmt.is("decorated_definition") && decoratorsOf(stmt.field("definition")!).some((d) => isApi(d, "declared_attr") || isApi(d.is("call") ? d.field("function") : null, "declared_attr"))) return true;
  }
  return false;
}

function isAttributeCall(value: SgNode): boolean {
  const call = unwrap(value);
  if (!call.is("call")) return false;
  const api = calleeOf(call);
  return !!api && ["mapped_column", "Column", "relationship", "column_property", "deferred", "synonym", "composite", "association_proxy", "query_expression", "with_polymorphic"].includes(api.name);
}

function classAssignment(cls: SgNode, name: string): SgNode | null {
  for (const stmt of classStatements(cls)) {
    if (stmt.is("assignment") && stmt.field("left")?.text() === name) return stmt.field("right");
  }
  return null;
}

/** Every declarative class in `node`'s subtree. */
export function findModels(node: SgNode): Model[] {
  const out: Model[] = [];
  for (const cls of node.findAll({ rule: { kind: "class_definition" } })) {
    const model = modelFromClass(cls);
    if (model) out.push(model);
  }
  return out;
}

/** The declarative class a `class_definition` is, or null. */
export function modelFromClass(cls: SgNode): Model | null {
  const nameNode = cls.field("name")!;
  const decorators = decoratorsOf(cls);
  const supers = superclassesOf(cls);
  let kind: ModelKind | null = null;
  const registryMapped = decorators.some(isRegistryMapped);
  if (decorators.some(isAsDeclarative) || supers.some((s) => isApi(s, BASE_CLASSES))) kind = "base";
  else if (registryMapped) kind = "mapped";
  else if (supers.some((s) => lineageOf(s) !== null)) {
    const abstract = classAssignment(cls, "__abstract__");
    kind = abstract && boolValue(abstract) ? "abstract" : "mapped";
  } else if (hasSqlAlchemyAttributes(cls)) kind = "mixin";
  if (!kind) return null;
  const tableNameValue = classAssignment(cls, "__tablename__");
  const tableNode = classAssignment(cls, "__table__");
  const tableCall = tableNode && unwrap(tableNode).is("call") && isApi(unwrap(tableNode).field("function"), "Table") ? unwrap(tableNode) : null;
  return {
    node: cls,
    nameNode,
    name: nameNode.text(),
    kind,
    tableName: stringValue(tableNameValue) ?? (tableCall ? stringValue(argsOf(tableCall).positional[0]) : null),
    tableNameNode: tableNameValue,
    tableNode: tableCall,
    tableArgsNode: classAssignment(cls, "__table_args__"),
    superclassNodes: supers,
    registryMapped,
  };
}

/** The declarative class an expression names (`User`, `models.User`), in any workspace file, or null. */
export function modelOf(node: SgNode): Model | null {
  const decl = declarationOf(node);
  return decl?.is("class_definition") ? modelFromClass(decl) : null;
}

/** The declarative base a class or name is (`Base = declarative_base()`), as its call or class, or null. */
export function isDeclarativeBase(node: SgNode): boolean {
  const decl = node.is("class_definition") ? node : declarationOf(node);
  if (!decl) return false;
  if (decl.is("call")) return isBaseFactoryCall(decl);
  return decl.is("class_definition") && (decoratorsOf(decl).some(isAsDeclarative) || superclassesOf(decl).some((s) => isApi(s, BASE_CLASSES)));
}

/** `Base = declarative_base(...)` and `Base = registry().generate_base()` calls in `node`'s subtree. */
export function findBaseFactories(node: SgNode): { node: SgNode; nameNode: SgNode | null; api: string; clsNode: SgNode | null; metadataNode: SgNode | null }[] {
  const out: ReturnType<typeof findBaseFactories> = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    if (!isBaseFactoryCall(call)) continue;
    const args = argsOf(call);
    const fn = call.field("function")!;
    out.push({
      node: call,
      nameNode: assignmentOf(call)?.nameNode ?? null,
      api: fn.is("attribute") && fn.field("attribute")?.text() === "generate_base" ? "generate_base" : apiOf(fn)!.name,
      clsNode: args.keywords.get("cls") ?? null,
      metadataNode: args.keywords.get("metadata") ?? null,
    });
  }
  return out;
}

const columnCache = perFile(() => new Map<number, Column[]>());

/** The columns a declarative class declares in its body (inherited ones are on its bases and mixins). */
export function columnsOf(model: Model | SgNode): Column[] {
  const cls = "kind" in model && "nameNode" in model ? (model as Model).node : (model as SgNode);
  const cache = columnCache(cls);
  const hit = cache.get(cls.range().start.index);
  if (hit) return hit;
  const out: Column[] = [];
  for (const stmt of classStatements(cls)) {
    if (stmt.is("assignment")) {
      const left = stmt.field("left");
      const right = stmt.field("right");
      if (!left?.is("identifier")) continue;
      const type = stmt.field("type");
      if (!right) {
        // email: Mapped[str]
        const mapped = mappedOf(type);
        if (mapped?.kind === "Mapped") out.push(readColumn(stmt, left, null, type, null));
        continue;
      }
      const found = columnCall(right);
      if (found) out.push(readColumn(stmt, left, found.call, type, found.wrapper));
    } else if (stmt.is("decorated_definition")) {
      const fn = stmt.field("definition");
      if (!fn?.is("function_definition")) continue;
      if (!decoratorsOf(fn).some((d) => isApi(d.is("call") ? d.field("function") : d, "declared_attr"))) continue;
      const ret = fn.find({ rule: { kind: "return_statement" } });
      const value = ret?.children().find((c) => c.isNamed());
      const found = value ? columnCall(value) : null;
      if (found) out.push(readColumn(stmt, fn.field("name")!, found.call, null, "declared_attr"));
    }
  }
  cache.set(cls.range().start.index, out);
  return out;
}

function columnCall(value: SgNode): { call: SgNode; wrapper: Column["wrapper"] } | null {
  const call = unwrap(value);
  if (!call.is("call")) return null;
  const api = calleeOf(call);
  if (api?.name === "Column" || api?.name === "mapped_column") return { call, wrapper: null };
  if (api && COLUMN_PROPS.has(api.name)) {
    const inner = argsOf(call).positional[0];
    if (inner && unwrap(inner).is("call") && ["Column", "mapped_column"].includes(calleeOf(unwrap(inner))?.name ?? "")) {
      return { call: unwrap(inner), wrapper: api.name as "deferred" | "column_property" };
    }
  }
  return null;
}

/** A `Column(...)` call's parts. */
export function readColumnCall(call: SgNode) {
  const args = argsOf(call);
  let positional = [...args.positional];
  const dbName = positional[0] && stringValue(positional[0]) !== null ? stringValue(positional.shift()!) : null;
  let typeNode: SgNode | null = null;
  let foreignKeyNode: SgNode | null = null;
  for (const arg of positional) {
    const a = unwrap(arg);
    const callee = a.is("call") ? calleeOf(a) : null;
    if (callee?.name === "ForeignKey") foreignKeyNode = a;
    else if (callee?.name === "Sequence" || callee?.name === "Identity" || callee?.name === "Computed" || callee?.name === "CheckConstraint") continue;
    else if (!typeNode) typeNode = a;
  }
  const typeApi = typeNode ? apiOf(typeNode.is("call") ? typeNode.field("function") : typeNode) : null;
  const flag = (name: string) => boolValue(args.keywords.get(name)) === true;
  return {
    dbName,
    typeNode,
    typeName: typeApi ? typeApi.name : null,
    primaryKey: flag("primary_key"),
    nullable: boolValue(args.keywords.get("nullable")),
    unique: flag("unique"),
    index: flag("index"),
    foreignKeyNode,
    foreignKey: foreignKeyNode ? stringValue(argsOf(foreignKeyNode).positional[0]) : null,
    defaultNode: args.keywords.get("default") ?? null,
    serverDefaultNode: args.keywords.get("server_default") ?? null,
  };
}

const EMPTY_CALL = {
  dbName: null, typeNode: null, typeName: null, primaryKey: false, nullable: null, unique: false, index: false,
  foreignKeyNode: null, foreignKey: null, defaultNode: null, serverDefaultNode: null,
};

function readColumn(node: SgNode, nameNode: SgNode, call: SgNode | null, annotationNode: SgNode | null, wrapper: Column["wrapper"]): Column {
  const mapped = mappedOf(annotationNode);
  return {
    node,
    key: nameNode.text(),
    nameNode,
    api: call ? (calleeOf(call)!.name as "Column" | "mapped_column") : null,
    callNode: call,
    mappedTypeNode: mapped?.inner ?? null,
    optional: mapped?.optional ?? false,
    ...(call ? readColumnCall(call) : EMPTY_CALL),
    annotationNode,
    wrapper,
  };
}

/** The relationships a declarative class declares in its body. */
export function relationshipsOf(model: Model | SgNode): Relationship[] {
  const cls = "kind" in model && "nameNode" in model ? (model as Model).node : (model as SgNode);
  const out: Relationship[] = [];
  for (const stmt of classStatements(cls)) {
    let nameNode: SgNode | null = null;
    let value: SgNode | null = null;
    let annotationNode: SgNode | null = null;
    if (stmt.is("assignment")) {
      nameNode = stmt.field("left");
      value = stmt.field("right");
      annotationNode = stmt.field("type");
    } else if (stmt.is("decorated_definition")) {
      const fn = stmt.field("definition");
      if (fn?.is("function_definition") && decoratorsOf(fn).some((d) => isApi(d.is("call") ? d.field("function") : d, "declared_attr"))) {
        nameNode = fn.field("name");
        value = fn.find({ rule: { kind: "return_statement" } })?.children().find((c) => c.isNamed()) ?? null;
      }
    }
    if (!nameNode?.is("identifier") || !value) continue;
    const call = unwrap(value);
    if (!call.is("call")) continue;
    const api = calleeOf(call);
    if (api?.name !== "relationship") continue;
    out.push(readRelationship(stmt, nameNode, call, annotationNode));
  }
  return out;
}

/** A `relationship(...)` call's parts. */
export function readRelationshipCall(call: SgNode) {
  const args = argsOf(call);
  const targetNode = args.positional[0] ?? args.keywords.get("argument") ?? null;
  let target: string | null = null;
  if (targetNode) {
    const t = unwrap(targetNode);
    target = stringValue(t) ?? (t.is("identifier") ? t.text() : t.is("attribute") ? t.field("attribute")!.text() : null);
    // lambda: Address
    if (!target && t.is("lambda")) {
      const body = t.field("body");
      if (body?.is("identifier")) target = body.text();
    }
  }
  const backrefNode = args.keywords.get("backref") ?? null;
  let backref: string | null = null;
  if (backrefNode) {
    const b = unwrap(backrefNode);
    backref = stringValue(b) ?? (b.is("call") && isApi(b.field("function"), "backref") ? stringValue(argsOf(b).positional[0]) : null);
  }
  return {
    target,
    targetNode,
    backPopulates: stringValue(args.keywords.get("back_populates")),
    backref,
    backrefNode,
    secondaryNode: args.keywords.get("secondary") ?? null,
    lazy: stringValue(args.keywords.get("lazy")) ?? (boolValue(args.keywords.get("lazy")) === null ? null : String(boolValue(args.keywords.get("lazy")))),
    uselist: boolValue(args.keywords.get("uselist")),
    cascade: stringValue(args.keywords.get("cascade")),
    orderByNode: args.keywords.get("order_by") ?? null,
    foreignKeysNode: args.keywords.get("foreign_keys") ?? null,
    splat: args.splat,
  };
}

function readRelationship(node: SgNode, nameNode: SgNode, call: SgNode, annotationNode: SgNode | null): Relationship {
  const read = readRelationshipCall(call);
  const mapped = mappedOf(annotationNode);
  return {
    node,
    key: nameNode.text(),
    nameNode,
    callNode: call,
    ...read,
    target: read.target ?? mapped?.target ?? null,
    mapped: mapped?.kind ?? null,
    collection: mapped?.collection ?? null,
    annotationNode,
  };
}

/** The class a relationship points to, through workspace files, or null (a string target needs `modelsByName`). */
export function targetOf(relationship: Relationship, modelsByName?: ReadonlyMap<string, Model>): Model | null {
  if (!relationship.targetNode) return relationship.target ? modelsByName?.get(relationship.target.split(".").at(-1)!) ?? null : null;
  const t = unwrap(relationship.targetNode);
  if (relationship.target && (stringValue(t) !== null || t.is("lambda"))) return modelsByName?.get(relationship.target.split(".").at(-1)!) ?? null;
  return modelOf(t);
}

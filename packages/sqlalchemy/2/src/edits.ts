// Edits on declarative classes. Each returns the edits and throws, naming the
// place, when the change can't be made safely.
import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, insertAfter, remove, replace } from "codemod/ast-edit";
import { calleeOf } from "./bindings.ts";
import { columnsOf, mappedOf, modelOf, relationshipsOf, type Column, type Model, type Relationship } from "./models.ts";
import type { Query } from "./queries.ts";
import { annotationCore, argsOf, classStatements, perFile, stringValue, unwrap, where } from "./syntax.ts";

function lastMember(model: Model) {
  const body = classStatements(model.node);
  const last = body.at(-1);
  if (!last) throw new Error(`${where(model.node)}: ${model.name} has an empty body`);
  // classStatements unwraps expression statements; insert after the statement itself.
  return last.parent()?.is("expression_statement") ? last.parent()! : last;
}

/** Add `key = <code>` at the end of a class's body: `addColumn(user, "bio", "Column(Text)")`. Throws when the class has the key. */
export function addColumn(model: Model, key: string, code: string): Edit[] {
  if (columnsOf(model).some((c) => c.key === key) || relationshipsOf(model).some((r) => r.key === key)) {
    throw new Error(`${where(model.node)}: ${model.name} already has \`${key}\``);
  }
  const last = lastMember(model);
  return [insertAfter(last, `${key} = ${code}`)];
}

/** Add `key = relationship(...)` at the end of a class's body. Throws when the class has the key. */
export function addRelationship(model: Model, key: string, code: string): Edit[] {
  return addColumn(model, key, code);
}

/**
 * Remove a column from its class. Throws when code in the class's file still
 * reads it as `<Class>.<key>`, naming the first place.
 */
export function removeColumn(model: Model, column: Column): Edit[] {
  const root = model.node.getRoot().root();
  for (const attr of root.findAll({ rule: { kind: "attribute" } })) {
    if (attr.field("object")?.text() === model.name && attr.field("attribute")?.text() === column.key) {
      throw new Error(`${where(attr)}: \`${attr.text()}\` still reads the column, so it can't be removed`);
    }
  }
  const stmt = column.node.parent()?.is("expression_statement") ? column.node.parent()! : column.node;
  return [remove(stmt)];
}

/** Rename the table a class maps to (`__tablename__`), keeping the class's name. */
export function setTableName(model: Model, name: string): Edit[] {
  if (!model.tableNameNode || stringValue(model.tableNameNode) === null) {
    throw new Error(`${where(model.node)}: ${model.name} has no \`__tablename__\` string to rename`);
  }
  return [replace(model.tableNameNode, JSON.stringify(name))];
}

/** The Python type a SQLAlchemy type maps to in `Mapped[...]`: a module to import (or null for builtins) and the name. */
export const PYTHON_TYPES: Record<string, { module: string | null; name: string }> = {
  Integer: { module: null, name: "int" },
  BigInteger: { module: null, name: "int" },
  SmallInteger: { module: null, name: "int" },
  INTEGER: { module: null, name: "int" },
  BIGINT: { module: null, name: "int" },
  SMALLINT: { module: null, name: "int" },
  String: { module: null, name: "str" },
  Text: { module: null, name: "str" },
  Unicode: { module: null, name: "str" },
  UnicodeText: { module: null, name: "str" },
  VARCHAR: { module: null, name: "str" },
  CHAR: { module: null, name: "str" },
  TEXT: { module: null, name: "str" },
  Boolean: { module: null, name: "bool" },
  BOOLEAN: { module: null, name: "bool" },
  Float: { module: null, name: "float" },
  FLOAT: { module: null, name: "float" },
  REAL: { module: null, name: "float" },
  Double: { module: null, name: "float" },
  Numeric: { module: "decimal", name: "Decimal" },
  NUMERIC: { module: "decimal", name: "Decimal" },
  DECIMAL: { module: "decimal", name: "Decimal" },
  DateTime: { module: "datetime", name: "datetime" },
  DATETIME: { module: "datetime", name: "datetime" },
  TIMESTAMP: { module: "datetime", name: "datetime" },
  Date: { module: "datetime", name: "date" },
  DATE: { module: "datetime", name: "date" },
  Time: { module: "datetime", name: "time" },
  TIME: { module: "datetime", name: "time" },
  Interval: { module: "datetime", name: "timedelta" },
  LargeBinary: { module: null, name: "bytes" },
  LargeBinaryType: { module: null, name: "bytes" },
  BLOB: { module: null, name: "bytes" },
  Uuid: { module: "uuid", name: "UUID" },
  UUID: { module: "uuid", name: "UUID" },
};

/** `x = value` to `x: annotation = value`, keeping edits made inside `value`. */
function annotate(assignment: SgNode, annotation: string): Edit {
  return replace(assignment, code(`$NAME: ${annotation} = $VALUE`, { NAME: assignment.field("left")!, VALUE: assignment.field("right")! }));
}

const importCache = perFile(() => new Map<string, string>());

/**
 * `name` from `module` in `node`'s file: the name to write and the import edit
 * (or none). Asked again for the same file, it gives the same name and no
 * edit (ensureImport would import it again under an alias), so the edits of
 * one file are meant to be committed together.
 */
function imported(node: SgNode, module: string, name: string): { name: string; edits: Edit[] } {
  const cache = importCache(node);
  const key = `${module}:${name}`;
  const hit = cache.get(key);
  if (hit) return { name: hit, edits: [] };
  const { name: local, edit } = ensureImport(node, { from: module, name });
  cache.set(key, local);
  return { name: local, edits: edit ? [edit] : [] };
}

export interface TypedOptions {
  /** How an optional type is written: `Optional[T]` (the default, any Python 3) or `T | None` (3.10+). */
  optional?: "Optional" | "union";
  /** The Python type for a column whose SQLAlchemy type isn't in `PYTHON_TYPES` (`GUID`, `Enum(Status)`), or null to throw. */
  typeFor?: (column: Column) => string | null;
}

function optionalOf(node: SgNode, inner: string, options: TypedOptions): { text: string; edits: Edit[] } {
  if (options.optional === "union") return { text: `${inner} | None`, edits: [] };
  const opt = imported(node, "typing", "Optional");
  return { text: `${opt.name}[${inner}]`, edits: opt.edits };
}

/**
 * The Python type of a column: its annotation when it has one (`id: int =
 * Column(...)`), `Enum(Status)`'s enum class, a `PYTHON_TYPES` entry, or
 * `options.typeFor`. Throws when none says.
 */
function pythonTypeOf(column: Column, options: TypedOptions): { text: string; edits: Edit[] } {
  if (column.annotationNode && !mappedOf(column.annotationNode)) return { text: annotationCore(column.annotationNode).text(), edits: [] };
  const typeCall = column.typeNode && unwrap(column.typeNode).is("call") ? unwrap(column.typeNode) : null;
  if (column.typeName === "Enum" && typeCall) {
    const first = argsOf(typeCall).positional[0];
    if (first && (first.is("identifier") || first.is("attribute"))) return { text: first.text(), edits: [] };
  }
  const known = column.typeName ? PYTHON_TYPES[column.typeName] : undefined;
  if (known) {
    if (!known.module) return { text: known.name, edits: [] };
    const i = imported(column.node, known.module, known.name);
    return { text: i.name, edits: i.edits };
  }
  const custom = options.typeFor?.(column);
  if (custom) return { text: custom, edits: [] };
  const what = column.typeNode ? `\`${column.typeNode.text()}\`` : "a type from its foreign key";
  throw new Error(`${where(column.node)}: \`${column.key}\` has ${what}, which maps to no Python type; pass typeFor to name one`);
}

/**
 * Type a column for `DeclarativeBase`: `email = Column(String(120), nullable=False)`
 * becomes `email: Mapped[str] = mapped_column(String(120), nullable=False)`.
 * A column is optional (`Mapped[Optional[str]]`) unless it is a primary key or
 * says `nullable=False`, as `Column` decides. Arguments stay as written.
 * Throws for a column wrapped in `deferred()`, `column_property()` or
 * `@declared_attr`, and for a type with no Python type.
 */
export function toMappedColumn(column: Column, options: TypedOptions = {}): Edit[] {
  if (column.api !== "Column" || !column.callNode) return [];
  if (column.wrapper) throw new Error(`${where(column.node)}: \`${column.key}\` is wrapped in ${column.wrapper}, so it stays a Column`);
  const assignment = column.node;
  if (!assignment.is("assignment")) return [];
  const edits: Edit[] = [];
  const py = pythonTypeOf(column, options);
  edits.push(...py.edits);
  const optional = !column.primaryKey && column.nullable !== false;
  let inner = py.text;
  if (optional) {
    const o = optionalOf(column.node, py.text, options);
    inner = o.text;
    edits.push(...o.edits);
  }
  const mapped = imported(column.node, "sqlalchemy.orm", "Mapped");
  const fn = imported(column.node, "sqlalchemy.orm", "mapped_column");
  edits.push(...mapped.edits, ...fn.edits);
  // Keep the call's arguments (and any edits inside them): replace the callee and the annotation only.
  edits.push(replace(column.callNode.field("function")!, fn.name));
  const annotation = `${mapped.name}[${inner}]`;
  if (column.annotationNode) edits.push(replace(column.annotationNode, annotation));
  else edits.push(annotate(assignment, annotation));
  return edits;
}

/**
 * Type a relationship for `DeclarativeBase`: `addresses = relationship("Address")`
 * becomes `addresses: Mapped[List["Address"]] = relationship("Address")`.
 * The direction comes from the class's foreign keys: a column with a foreign
 * key to the target's table makes it many-to-one (`Mapped[Optional["User"]]`);
 * `uselist=False` makes it one-to-one; `secondary=` or none makes it a list.
 * `lazy="dynamic"` becomes `DynamicMapped[...]`. Throws when the target isn't
 * a class name, or the class isn't found in `modelsByName`.
 */
export function toMappedRelationship(model: Model, relationship: Relationship, modelsByName: ReadonlyMap<string, Model>, options: TypedOptions = {}): Edit[] {
  if (relationship.mapped) return [];
  if (!relationship.node.is("assignment")) throw new Error(`${where(relationship.node)}: \`${relationship.key}\` isn't an attribute assignment, so it can't take an annotation`);
  const name = relationship.target?.split(".").at(-1);
  if (!name) throw new Error(`${where(relationship.callNode)}: \`${relationship.key}\`'s target isn't a class name`);
  const target = modelsByName.get(name);
  if (!target) throw new Error(`${where(relationship.callNode)}: \`${relationship.key}\` points to ${name}, which isn't among the mapped classes`);
  const edits: Edit[] = [];
  const quoted = JSON.stringify(name);
  const manyToOne = !relationship.secondaryNode && !!target.tableName && columnsOf(model).some((c) => c.foreignKey?.split(".")[0] === target.tableName);
  const scalar = relationship.uselist === false || (manyToOne && relationship.uselist !== true);
  let inner: string;
  if (scalar) {
    const o = optionalOf(model.node, quoted, options);
    inner = o.text;
    edits.push(...o.edits);
  } else {
    const kind = relationship.lazy === "dynamic" ? "DynamicMapped" : relationship.lazy === "write_only" ? "WriteOnlyMapped" : "Mapped";
    const list = imported(model.node, "typing", "List");
    const m = imported(model.node, "sqlalchemy.orm", kind);
    edits.push(...list.edits, ...m.edits, annotate(relationship.node, `${m.name}[${list.name}[${quoted}]]`));
    return edits;
  }
  const m = imported(model.node, "sqlalchemy.orm", "Mapped");
  edits.push(...m.edits, annotate(relationship.node, `${m.name}[${inner}]`));
  return edits;
}

/** How a query's last method maps to running a `select()`. */
const TERMINALS: Record<string, string> = {
  all: ".all()",
  first: ".first()",
  one: ".one()",
  one_or_none: ".one_or_none()",
};

/** Query methods that `Select` has under the same name, and `filter`, which it also has, written `where`. */
const SELECT_METHODS = new Set([
  "filter", "where", "filter_by", "join", "outerjoin", "options", "order_by", "group_by", "having", "limit", "offset",
  "distinct", "select_from", "add_columns", "execution_options", "correlate", "with_for_update", "prefix_with",
  "suffix_with", "with_hint", "slice",
]);
const EXECUTION_OPTIONS: Record<string, string> = { yield_per: "yield_per", populate_existing: "populate_existing" };

/**
 * Rewrite a `session.query(...)` chain as a `select()` run by the session,
 * with the same rows:
 *
 * - `session.query(User).filter(...).all()` → `session.scalars(select(User).where(...)).all()`
 * - `session.query(User.id, User.name).all()` → `session.execute(select(User.id, User.name)).all()` (rows, as before)
 * - `.first()` → `.limit(1)` and `.first()`; `.one()`, `.one_or_none()` keep their names
 * - `.scalar()` → `.scalar_one_or_none()` (it still raises on several rows)
 * - `.count()` → `session.scalar(select(func.count()).select_from(select(...).subquery()))`
 * - `.get(id)` on a bare query → `session.get(User, id)`
 * - `.delete()`, `.update(values)` → `session.execute(delete(User).where(...)).rowcount`
 * - `.yield_per(n)`, `.populate_existing()` → `.execution_options(...)`
 * - with `joinedload(...)` in `.options()`, or a join on a query of one class,
 *   results are made unique, as `Query` did
 *
 * Throws, naming the method, for a query kept or iterated without a method
 * that runs it, for methods `select()` has no form of, and for one entity
 * that may be a class or a column (`session.query(cls)`), since that decides
 * between `scalars()` and `execute()`.
 */
/** What one query entity gives back: objects of a mapped class, or column values; null when the code doesn't say. */
function entityRows(node: SgNode): "objects" | "columns" | null {
  const n = unwrap(node);
  if (modelOf(n)) return "objects";
  if (n.is("call")) {
    const api = calleeOf(n);
    if (!api) return null;
    return api.name === "aliased" || api.name === "with_polymorphic" ? "objects" : "columns";
  }
  if (n.is("attribute")) {
    const object = n.field("object")!;
    // `User.name`, `users.c.name`
    if (modelOf(object) || (object.is("attribute") && object.field("attribute")?.text() === "c")) return "columns";
  }
  return null;
}

export function queryToSelect(query: Query): Edit[] {
  if (!query.terminal) throw new Error(`${where(query.queryNode)}: the query is kept or iterated, not run here, so it can't become a select() in place`);
  const session = query.sessionNode;
  const values: Record<string, SgNode> = { SESSION: session };
  let n = 0;
  const hole = (node: SgNode) => {
    const key = `A${n++}`;
    values[key] = node;
    return `$${key}`;
  };
  const argText = (call: SgNode) => {
    const list = call.field("arguments");
    return list ? list.children().filter((c) => c.isNamed() && !c.is("comment")).map(hole).join(", ") : "";
  };
  const edits: Edit[] = [];
  const names = new Map<string, string>();
  const name = (module: string, n: string) => {
    const key = `${module}:${n}`;
    if (!names.has(key)) {
      const i = imported(query.queryNode, module, n);
      edits.push(...i.edits);
      names.set(key, i.name);
    }
    return names.get(key)!;
  };
  const entities = argText(query.queryNode);
  const chain = query.chain.slice(0, -1);
  const terminal = query.chain.at(-1)!;
  const singleEntity = query.entityNodes.length === 1 && !!modelOf(query.entityNodes[0]!);
  let methods = "";
  const execOptions: string[] = [];
  let unique = false;
  for (const link of chain) {
    if (EXECUTION_OPTIONS[link.method]) {
      execOptions.push(`${EXECUTION_OPTIONS[link.method]}=${link.args[0] ? hole(link.args[0]) : "True"}`);
      continue;
    }
    if (!SELECT_METHODS.has(link.method)) throw new Error(`${where(link.node)}: \`.${link.method}()\` has no select() form`);
    // Query gave each object once; a join can give one object on several rows, and so can joinedload().
    if (link.method === "options" && link.args.some((a) => /\bjoinedload\b/.test(a.text()))) unique = true;
    if (link.method === "join" || link.method === "outerjoin") unique = true;
    methods += `.${link.method === "filter" ? "where" : link.method}(${argText(link.node)})`;
  }
  if (execOptions.length) methods += `.execution_options(${execOptions.join(", ")})`;
  const select = () => `${name("sqlalchemy", "select")}(${entities})${methods}`;
  let text: string;
  switch (terminal.method) {
    case "all":
    case "first":
    case "one":
    case "one_or_none": {
      const rows = query.entityNodes.length === 1 ? entityRows(query.entityNodes[0]!) : "columns";
      if (rows === null) {
        throw new Error(`${where(query.entityNodes[0]!)}: can't tell whether \`${query.entityNodes[0]!.text()}\` is a mapped class or a column, which decides between session.scalars() and session.execute()`);
      }
      const limit = terminal.method === "first" ? ".limit(1)" : "";
      const run = rows === "objects" ? `$SESSION.scalars(${select()}${limit})` : `$SESSION.execute(${select()}${limit})`;
      // Rows of columns were never made unique; only joinedload() needs it there.
      const uniqueRows = rows === "objects" ? unique : chain.some((l) => l.method === "options" && l.args.some((a) => /\bjoinedload\b/.test(a.text())));
      text = `${run}${uniqueRows ? ".unique()" : ""}${TERMINALS[terminal.method]}`;
      break;
    }
    case "scalar":
      text = `$SESSION.execute(${select()})${unique ? ".unique()" : ""}.scalar_one_or_none()`;
      break;
    case "count":
      text = `$SESSION.scalar(${name("sqlalchemy", "select")}(${name("sqlalchemy", "func")}.count()).select_from(${select()}.subquery()))`;
      break;
    case "get":
      if (chain.length || !singleEntity) throw new Error(`${where(terminal.node)}: \`.get()\` after other methods has no session.get() form`);
      text = `$SESSION.get(${entities}, ${argText(terminal.node)})`;
      break;
    case "delete":
    case "update": {
      if (!singleEntity) throw new Error(`${where(terminal.node)}: a bulk ${terminal.method} needs one mapped class`);
      const args = argsOf(terminal.node);
      const where_ = chain.every((c) => c.method === "filter" || c.method === "where" || c.method === "filter_by");
      if (!where_) throw new Error(`${where(terminal.node)}: a bulk ${terminal.method} after \`.${chain.find((c) => c.method !== "filter" && c.method !== "where" && c.method !== "filter_by")!.method}()\` has no ${terminal.method}() form`);
      const sync = args.keywords.get("synchronize_session");
      const values_ = terminal.method === "update" ? args.positional[0] ?? args.keywords.get("values") : null;
      if (terminal.method === "update" && !values_) throw new Error(`${where(terminal.node)}: \`.update()\` without values`);
      let stmt = `${name("sqlalchemy", terminal.method)}(${entities})${methods}`;
      if (values_) stmt += `.values(${hole(values_)})`;
      if (sync) stmt += `.execution_options(synchronize_session=${hole(sync)})`;
      text = `$SESSION.execute(${stmt}).rowcount`;
      break;
    }
    default:
      throw new Error(`${where(terminal.node)}: \`.${terminal.method}()\` has no select() form`);
  }
  edits.push(replace(query.node, code(text, values)));
  return edits;
}

import type { SgNode } from "codemod/ast-grep";
import { apiOf, args, declaratorOf, importTable, unquote } from "./bindings.ts";
import { assignment, returned, stringValue, unwrap } from "./syntax.ts";

export type Dialect = "pg" | "mysql" | "sqlite" | "singlestore" | "cockroach" | "mssql";

/** Table functions and the dialect each builds for. */
export const TABLE_FUNCTIONS: Record<string, Dialect> = {
  pgTable: "pg",
  mysqlTable: "mysql",
  sqliteTable: "sqlite",
  singlestoreTable: "singlestore",
  cockroachTable: "cockroach",
  mssqlTable: "mssql",
};

/** `pgSchema("auth")` and its kin: their `.table()` builds a table in that schema. */
export const SCHEMA_FUNCTIONS: Record<string, Dialect> = {
  pgSchema: "pg",
  mysqlSchema: "mysql",
  mysqlDatabase: "mysql",
  singlestoreSchema: "singlestore",
  cockroachSchema: "cockroach",
  mssqlSchema: "mssql",
};

/** `pgTableCreator((name) => ...)` and its kin: the function they return builds tables. */
export const CREATOR_FUNCTIONS: Record<string, Dialect> = {
  pgTableCreator: "pg",
  mysqlTableCreator: "mysql",
  sqliteTableCreator: "sqlite",
  singlestoreTableCreator: "singlestore",
  cockroachTableCreator: "cockroach",
  mssqlTableCreator: "mssql",
};

/** The `*-core` entry points and their dialects, for `snakeCase.table` and `camelCase.table`. */
const CORE_DIALECTS: Record<string, Dialect> = {
  "drizzle-orm/pg-core": "pg",
  "drizzle-orm/mysql-core": "mysql",
  "drizzle-orm/sqlite-core": "sqlite",
  "drizzle-orm/singlestore-core": "singlestore",
  "drizzle-orm/cockroach-core": "cockroach",
  "drizzle-orm/mssql-core": "mssql",
};

const CASINGS: Record<string, "snake_case" | "camelCase"> = { snakeCase: "snake_case", camelCase: "camelCase" };

/** `snakeCase` or `camelCase` from a `*-core` entry point at `node`: its casing and dialect, or null. */
function casingObject(node: SgNode | null | undefined): { casing: "snake_case" | "camelCase"; dialect: Dialect } | null {
  const api = apiOf(node);
  return api && api.name in CASINGS && api.module in CORE_DIALECTS ? { casing: CASINGS[api.name]!, dialect: CORE_DIALECTS[api.module]! } : null;
}

/** A table definition. */
export interface Table {
  /** The call that builds it: `pgTable("users", {...})`. */
  node: SgNode;
  dialect: Dialect;
  /** How it is built: `pgTable`, `pgTable.withRLS`, `schema.table` (a `pgSchema`'s), `creator` (a `pgTableCreator`'s function), or `casing.table` (`snakeCase.table`, `camelCase.table`). */
  api: string;
  /** The casing its columns' database names get from `snakeCase.table` / `camelCase.table` (or their `.schema(...)`), or null. */
  casing: "snake_case" | "camelCase" | null;
  /** The name of the const it is assigned to, which is its key in `defineRelations(schema)`; null when it isn't assigned. */
  name: string | null;
  nameNode: SgNode | null;
  exported: boolean;
  /** The table's name in the database: the first argument, when it is a string. */
  dbName: string | null;
  dbNameNode: SgNode;
  /** The database schema of a `pgSchema("auth").table(...)`, when it is a string. */
  schema: string | null;
  /** The columns argument: an object, or a function of the column builders. */
  columnsNode: SgNode;
  /** The third argument (indexes, constraints), or null. */
  extraConfigNode: SgNode | null;
  /** Whether the third argument returns an array (current) or an object keyed by name (deprecated). */
  extraConfigForm: "array" | "object" | null;
  /** Whether row-level security is on (`pgTable.withRLS`). */
  rls: boolean;
}

/** A column of a table. */
export interface Column {
  /** The property that declares it: `email: text("email").notNull()`. */
  node: SgNode;
  /** Its key on the table (`users.email`). */
  key: string;
  keyNode: SgNode;
  /** The column builder chain. */
  valueNode: SgNode;
  /** The builder it starts from: `text`, `integer`; an enum's const name (`statusEnum`); null when not a call. */
  type: string | null;
  typeNode: SgNode | null;
  /** Whether `type` is a `pgEnum` the workspace declares. */
  isEnum: boolean;
  /** The column's name in the database, when the builder is given one. */
  dbName: string | null;
  /** The chained methods, in order: `["notNull", "default", "references"]`. */
  methods: string[];
  notNull: boolean;
  primaryKey: boolean;
  unique: boolean;
  /** Whether the database or Drizzle fills it in: a default, a generated value, an identity or a serial type. */
  hasDefault: boolean;
  /** Its foreign key from `.references(() => users.id)`, or null. */
  references: { table: string; column: string; tableNode: SgNode; columnNode: SgNode; node: SgNode } | null;
  /** The spread (`...timestamps`) it comes from, when declared in a shared object. */
  viaSpreadNode: SgNode | null;
}

/** A `pgEnum("status", [...])`. */
export interface Enum {
  node: SgNode;
  name: string | null;
  nameNode: SgNode | null;
  dbName: string | null;
  values: string[];
  valuesNode: SgNode | null;
}

const DEFAULT_METHODS = new Set(["default", "defaultNow", "defaultRandom", "$default", "$defaultFn", "generatedAlwaysAs", "generatedAlwaysAsIdentity", "generatedByDefaultAsIdentity", "autoincrement"]);
const SERIAL_TYPES = new Set(["serial", "smallserial", "bigserial"]);



/** The dialect a creator or schema call declared at `id` builds for, by its declarator, or null. */
function boundFactory(id: SgNode, table: Record<string, Dialect>): { dialect: Dialect; call: SgNode } | null {
  const declarator = declaratorOf(id);
  const value = declarator?.field("value");
  if (!value) return null;
  const call = unwrap(value);
  if (!call.is("call_expression")) return null;
  const api = apiOf(call.field("function"));
  return api && api.name in table ? { dialect: table[api.name]!, call } : null;
}


/** The table `call` builds, or null when it is not a Drizzle table call. */
export function tableFromCall(call: SgNode): Table | null {
  if (!call.is("call_expression")) return null;
  const callee = call.field("function");
  if (!callee) return null;
  let dialect: Dialect | null = null;
  let api = "";
  let rls = false;
  let schema: string | null = null;
  let casing: Table["casing"] = null;
  const direct = apiOf(callee);
  if (direct && direct.name in TABLE_FUNCTIONS) {
    dialect = TABLE_FUNCTIONS[direct.name]!;
    api = direct.name;
  } else if (callee.is("member_expression")) {
    const object = callee.field("object")!;
    const property = callee.field("property")?.text();
    const base = apiOf(object);
    const cased = property === "table" ? casingObject(object) : null;
    if (cased) {
      dialect = cased.dialect;
      api = "casing.table";
      casing = cased.casing;
    } else if (property === "withRLS" && base && base.name in TABLE_FUNCTIONS) {
      dialect = TABLE_FUNCTIONS[base.name]!;
      api = `${base.name}.withRLS`;
      rls = true;
    } else if (property === "table" && object.is("identifier")) {
      const factory = boundFactory(object, SCHEMA_FUNCTIONS);
      if (factory) {
        dialect = factory.dialect;
        api = "schema.table";
        schema = stringValue(args(factory.call)[0]);
      }
    } else if (property === "table" && object.is("call_expression")) {
      const innerFn = object.field("function");
      const inner = apiOf(innerFn);
      const casedSchema = innerFn?.is("member_expression") && innerFn.field("property")?.text() === "schema" ? casingObject(innerFn.field("object")) : null;
      if (casedSchema) {
        dialect = casedSchema.dialect;
        api = "schema.table";
        casing = casedSchema.casing;
        schema = stringValue(args(object)[0]);
      } else if (inner && inner.name in SCHEMA_FUNCTIONS) {
        dialect = SCHEMA_FUNCTIONS[inner.name]!;
        api = "schema.table";
        schema = stringValue(args(object)[0]);
      }
    }
  } else if (callee.is("identifier")) {
    // A pgTableCreator's function, local or imported from a workspace module.
    const [first, second] = args(call);
    if (first && second && (second.is("object") || second.is("arrow_function"))) {
      const factory = boundFactory(callee, CREATOR_FUNCTIONS);
      if (factory) {
        dialect = factory.dialect;
        api = "creator";
      }
    }
  }
  if (!dialect) return null;
  const [dbNameNode, columnsNode, extraConfigNode] = args(call);
  if (!dbNameNode || !columnsNode) return null;
  const { nameNode, exported } = assignment(call);
  return {
    node: call,
    dialect,
    api,
    name: nameNode?.text() ?? null,
    nameNode,
    exported,
    dbName: stringValue(dbNameNode),
    dbNameNode,
    schema,
    casing,
    columnsNode,
    extraConfigNode: extraConfigNode ?? null,
    extraConfigForm: extraConfigNode ? extraConfigFormOf(extraConfigNode) : null,
    rls,
  };
}


function extraConfigFormOf(node: SgNode): "array" | "object" | null {
  const value = node.is("arrow_function") || node.is("function_expression") ? returned(node) : null;
  if (value?.is("array")) return "array";
  if (value?.is("object")) return "object";
  return null;
}

/** Every Drizzle table built in `node`'s subtree. */
export function findTables(node: SgNode): Table[] {
  const out: Table[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee) continue;
    // Cheap filter: table calls take a name and columns.
    const [first, second] = args(call);
    if (!first || !second) continue;
    const table = tableFromCall(call);
    if (table) out.push(table);
  }
  return out;
}

/** The table `node` names (an identifier, `schema.users` of a namespace import, or a table call), in any workspace file, or null. */
export function tableOf(node: SgNode | null | undefined): Table | null {
  if (!node) return null;
  const n = unwrap(node);
  if (n.is("call_expression")) return tableFromCall(n);
  if (n.is("member_expression")) {
    const object = n.field("object");
    const property = n.field("property");
    if (!object?.is("identifier") || !property) return null;
    const entry = importTable(object).get(object.text());
    if (!entry || entry.imported !== "*") return null;
    let found;
    try {
      found = n.getRoot().resolveExport(entry.module, property.text());
    } catch {
      return null;
    }
    if (!found) return null;
    for (const candidate of [found.node, ...found.node.ancestors()]) {
      if (candidate.is("variable_declarator")) {
        const value = candidate.field("value");
        return value ? tableFromCall(unwrap(value)) : null;
      }
      if (candidate.is("program")) break;
    }
    return null;
  }
  if (!n.is("identifier")) return null;
  const declarator = declaratorOf(n);
  const value = declarator?.field("value");
  return value ? tableFromCall(unwrap(value)) : null;
}

/** The object a table's columns argument is or returns. */
function columnsObject(table: Table): SgNode | null {
  let object: SgNode | null = unwrap(table.columnsNode);
  if (object.is("arrow_function") || object.is("function_expression")) object = returned(object);
  return object?.is("object") ? object : null;
}

function readColumn(pair: SgNode, viaSpreadNode: SgNode | null): Column | null {
  const keyNode = pair.field("key");
  const valueNode = pair.field("value");
  if (!keyNode || !valueNode) return null;
  const methods: { name: string; call: SgNode }[] = [];
  let n = unwrap(valueNode);
  while (n.is("call_expression")) {
    const fn = n.field("function");
    if (fn?.is("member_expression") && fn.field("object") && unwrap(fn.field("object")!).is("call_expression")) {
      methods.unshift({ name: fn.field("property")!.text(), call: n });
      n = unwrap(fn.field("object")!);
      continue;
    }
    break;
  }
  let type: string | null = null;
  let typeNode: SgNode | null = null;
  let dbName: string | null = null;
  let isEnum = false;
  if (n.is("call_expression")) {
    typeNode = n.field("function");
    const api = apiOf(typeNode);
    if (api) type = api.name;
    else if (typeNode?.is("member_expression")) type = typeNode.field("property")?.text() ?? null; // (t) => ({ id: t.integer() })
    else if (typeNode?.is("identifier")) {
      type = typeNode.text();
      const declarator = declaratorOf(typeNode);
      const value = declarator?.field("value");
      const inner = value ? unwrap(value) : null;
      isEnum = !!inner?.is("call_expression") && ["pgEnum", "gelEnum"].includes(apiOf(inner.field("function"))?.name ?? "");
    }
    dbName = stringValue(args(n)[0]);
  }
  const names = methods.map((m) => m.name);
  let references: Column["references"] = null;
  const ref = methods.find((m) => m.name === "references");
  if (ref) {
    const fn = args(ref.call)[0];
    const target = fn && (fn.is("arrow_function") || fn.is("function_expression")) ? returned(fn) : null;
    if (target?.is("member_expression")) {
      const tableNode = target.field("object")!;
      const columnNode = target.field("property")!;
      references = { table: tableNode.text(), column: columnNode.text(), tableNode, columnNode, node: ref.call };
    }
  }
  return {
    node: pair,
    key: unquote(keyNode.text()),
    keyNode,
    valueNode,
    type,
    typeNode,
    isEnum,
    dbName,
    methods: names,
    notNull: names.includes("notNull") || names.includes("primaryKey"),
    primaryKey: names.includes("primaryKey"),
    unique: names.includes("unique"),
    hasDefault: names.some((m) => DEFAULT_METHODS.has(m)) || (type !== null && SERIAL_TYPES.has(type)),
    references,
    viaSpreadNode,
  };
}

/** A table's columns, in order, with those spread in from a shared object (`...timestamps`) when it resolves. */
export function columnsOf(table: Table): Column[] {
  const out: Column[] = [];
  for (const child of columnsObject(table)?.children() ?? []) {
    if (child.is("pair")) {
      const column = readColumn(child, null);
      if (column) out.push(column);
    } else if (child.is("spread_element")) {
      const id = child.child(1);
      const declarator = id?.is("identifier") ? declaratorOf(id) : null;
      const value = declarator?.field("value");
      const shared = value ? unwrap(value) : null;
      if (!shared?.is("object")) continue;
      for (const pair of shared.children().filter((c) => c.is("pair"))) {
        const column = readColumn(pair, child);
        if (column) out.push(column);
      }
    }
  }
  return out;
}

/** The column `node` (`users.email`) refers to, or null when its object isn't a table. */
export function columnOf(node: SgNode | null | undefined): { table: Table; column: Column } | null {
  if (!node) return null;
  const n = unwrap(node);
  if (!n.is("member_expression")) return null;
  const table = tableOf(n.field("object"));
  if (!table) return null;
  const key = n.field("property")?.text();
  const column = columnsOf(table).find((c) => c.key === key);
  return column ? { table, column } : null;
}

/** Every `pgEnum(...)` in `node`'s subtree. */
export function findEnums(node: SgNode): Enum[] {
  const out: Enum[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const api = apiOf(call.field("function"));
    if (!api || !["pgEnum", "cockroachEnum"].includes(api.name)) continue;
    const [nameArg, valuesArg] = args(call);
    const { nameNode } = assignment(call);
    // An array of values, or an object whose values are the enum's (a TypeScript-enum-like object).
    const items = valuesArg?.is("array") ? valuesArg.children() : valuesArg?.is("object") ? valuesArg.children().filter((c) => c.is("pair")).map((p) => p.field("value")!) : [];
    const values = items.map(stringValue).filter((v): v is string => v !== null);
    out.push({ node: call, name: nameNode?.text() ?? null, nameNode, dbName: stringValue(nameArg), values, valuesNode: valuesArg ?? null });
  }
  return out;
}


import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, isApi } from "./bindings.ts";
import { findClients } from "./clients.ts";
import { addColumn, extraConfigToArray, removeColumn, setTableDbName } from "./edits.ts";
import { findBuilderQueries, findQueries } from "./queries.ts";
import { findRelationDefinitions, findRelations, oppositeOf } from "./relations.ts";
import { columnOf, columnsOf, findEnums, findTables, tableOf } from "./schema.ts";
import { security } from "./security.ts";
import { findValidators } from "./validators.ts";
import { checkMajor } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Client } from "./clients.ts";
export type { BuilderQuery, Query, QueryConfig, WithEntry } from "./queries.ts";
export type { ColumnRef, Relation, RelationsDefinition, RelationsTable } from "./relations.ts";
export type { Column, Dialect, Enum, Table } from "./schema.ts";
export type { Validator } from "./validators.ts";
export { CREATOR_FUNCTIONS, SCHEMA_FUNCTIONS, TABLE_FUNCTIONS } from "./schema.ts";
export { VALIDATOR_MODULES } from "./bindings.ts";

export interface DrizzleOptions {
  /** Check that each file's package.json declares Drizzle ORM 1.x before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The Drizzle ORM 1.x model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findTables, columnsOf, findRelations } = drizzle();
 * for (const table of findTables(root)) columnsOf(table).map((c) => c.key); // ["id", "email"]
 * ```
 *
 * Recognizes Drizzle through its imports (`drizzle-orm` and its entry points), named, aliased or namespace.
 *
 * Each helper throws, naming the file and its declared range, when the file's
 * package.json doesn't declare drizzle-orm 1.x, unless `checkVersion` is false.
 */
export function drizzle(options: DrizzleOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`drizzle(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  /** `fn`, checking the file of its first argument (a node, or a record's `node`) first. */
  const checked = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A): R => {
    const first = args[0] as SgNode | { node: SgNode } | null | undefined;
    if (check && first) checkMajor("getRoot" in first ? first : first.node);
    return fn(...args);
  };

  return {
    /**
     * What the security models need: which calls take SQL text as it is, which bind their values,
     * and which write or delete. It never checks the declared version: an audit reads what is there.
     */
    security,
    apiOf: checked(apiOf),
    isApi: checked(isApi),
    findApiCalls: checked(findApiCalls),
    /** Tables: `pgTable`, `mysqlTable`, `sqliteTable`... calls, `snakeCase.table` and `camelCase.table`, a `pgSchema`'s `.table()`, and a `pgTableCreator`'s function. */
    findTables: checked(findTables),
    /** The table an identifier (or `schema.users` of a namespace import) names, in any workspace file, or null. */
    tableOf: checked(tableOf),
    /** A table's columns, with their builder, database name, constraints, default and foreign key. */
    columnsOf: checked(columnsOf),
    /** The table and column `users.email` refers to, or null. */
    columnOf: checked(columnOf),
    /** `pgEnum(...)` declarations with their values. */
    findEnums: checked(findEnums),
    /** Every relation (`r.one.users(...)`, `r.many.posts(...)`) in `defineRelations` and `defineRelationsPart` calls. */
    findRelations: checked(findRelations),
    /** `defineRelations(schema, (r) => ...)` and `defineRelationsPart(...)` calls, each with its tables and relations. */
    findRelationDefinitions: checked(findRelationDefinitions),
    /** The relation back that gives a relation without `from`/`to` its columns (same `alias`, or the only one back), or null. */
    oppositeOf: checked(oppositeOf),
    /** `drizzle(...)` clients with their driver, client or connection, and `relations`. */
    findClients: checked(findClients),
    /** Relational queries: `db.query.users.findMany({ where: { id: 1 }, orderBy, with, ... })`. */
    findQueries: checked(findQueries),
    /** Builder queries: `db.select().from(users).where(...)`, `insert`, `update`, `delete`, `$count`. */
    findBuilderQueries: checked(findBuilderQueries),
    /** `createInsertSchema(users)` and its kin from `drizzle-orm/zod`, `/valibot`, `/typebox`, `/arktype` and `/effect-schema`. */
    findValidators: checked(findValidators),

    /** Edit: a table's third argument from the deprecated object form to an array. */
    extraConfigToArray: checked(extraConfigToArray),
    /** Edit: add a column to a table. */
    addColumn: checked(addColumn),
    /** Edit: remove a column nothing reads. */
    removeColumn: checked(removeColumn),
    /** Edit: rename a table in the database. */
    setTableDbName: checked(setTableDbName),
  };
}

export default drizzle;

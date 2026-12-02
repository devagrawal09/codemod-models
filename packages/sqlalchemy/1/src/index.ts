import type { SgNode } from "codemod/ast-grep";
import { apiOf, findApiCalls, isApi, localNameFor } from "./bindings.ts";
import { findCases, findMetadata, findMethodCalls, findStatements, findTables } from "./core.ts";
import { addColumn, addRelationship, removeColumn, setTableName } from "./edits.ts";
import { findEngines, findSessionFactories, holdsOf } from "./engines.ts";
import { columnsOf, findBaseFactories, findModels, isDeclarativeBase, modelOf, relationshipsOf, targetOf } from "./models.ts";
import { findEvents, findExecutions, findLoaderOptions, findQueries } from "./queries.ts";
import { checkMajor } from "./version.ts";

export type { ApiRef } from "./bindings.ts";
export type { Case, MetaData, Statement, StatementKind, Table, TableColumn } from "./core.ts";
export type { Engine, Holds, SessionFactory } from "./engines.ts";
export type { Column, Model, ModelKind, Relationship } from "./models.ts";
export type { EventListener, ExecutedKind, Execution, LoaderOption, Query } from "./queries.ts";
export { LOADER_OPTIONS, QUERY_CHAIN, QUERY_TERMINALS } from "./queries.ts";
export { MODULES } from "./modules.ts";
/** Where a file's SQLAlchemy requirement is declared, and the version it is taken to be written for. */
export { acceptsMajor, declarationFor, minVersion, type Declaration } from "./version.ts";

export interface SqlAlchemyOptions {
  /** Check that each file's project declares SQLAlchemy 1.x before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The SQLAlchemy 1.x model (written against 1.4). Call it inside a step and
 * take what you need:
 *
 * ```ts
 * const { findModels, columnsOf, findQueries } = sqlalchemy();
 * for (const model of findModels(root)) columnsOf(model).map((c) => c.key); // ["id", "email"]
 * ```
 *
 * Recognizes SQLAlchemy through its imports (`sqlalchemy`, its submodules,
 * `import sqlalchemy as sa`), across workspace re-exports.
 *
 * Each helper throws, naming the file and its declared range, when the
 * nearest pyproject.toml, setup.py, setup.cfg, Pipfile or requirements file
 * doesn't declare SQLAlchemy 1.x (a lockfile next to it wins over the range),
 * unless `checkVersion` is false.
 */
export function sqlalchemy(options: SqlAlchemyOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`sqlalchemy(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  const checked = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A): R => {
    const first = args[0] as SgNode | { node: SgNode } | null | undefined;
    if (check && first) checkMajor("getRoot" in first ? first : first.node);
    return fn(...args);
  };

  return {
    /** The SQLAlchemy name an expression refers to (`sa.Column` → `sqlalchemy.Column`), or null. */
    apiOf: checked(apiOf),
    isApi: checked(isApi),
    findApiCalls: checked(findApiCalls),
    /** The name a file already uses for an API (`sa.select`, `select`), or null when it doesn't import it. */
    localNameFor: checked(localNameFor),

    /** Declarative classes: bases, mapped classes, abstract classes and mixins. */
    findModels: checked(findModels),
    /** The declarative class a name refers to, in any workspace file, or null. */
    modelOf: checked(modelOf),
    /** Whether a name or class is a declarative base (`declarative_base()`, `@as_declarative`). */
    isDeclarativeBase: checked(isDeclarativeBase),
    /** `declarative_base(...)` and `registry().generate_base()` calls. */
    findBaseFactories: checked(findBaseFactories),
    /** A class's `Column(...)` attributes, with type, constraints, foreign key and wrapper. */
    columnsOf: checked(columnsOf),
    /** A class's `relationship(...)` attributes, with target, backref and loading options. */
    relationshipsOf: checked(relationshipsOf),
    /** The class a relationship points to, or null. */
    targetOf: checked(targetOf),

    /** `Table("users", metadata, Column(...))` calls. */
    findTables: checked(findTables),
    /** `MetaData(...)` calls, with `bind=`. */
    findMetadata: checked(findMetadata),
    /** `select`, `insert`, `update`, `delete`, `text`, `exists`, `union`, as functions or table methods. */
    findStatements: checked(findStatements),
    /** `case(...)` calls and their form. */
    findCases: checked(findCases),
    /** Calls of the given methods (`as_scalar`, `apply_labels`...), skipping module functions. */
    findMethodCalls: checked(findMethodCalls),

    /** `create_engine(...)` and its kin, with options and whether the engine is 2.0-style. */
    findEngines: checked(findEngines),
    /** `sessionmaker(...)`, `scoped_session(...)`, `Session(...)`, with `bind`, `autocommit` and `future`. */
    findSessionFactories: checked(findSessionFactories),
    /** What an expression holds: an engine, a connection, a session, a query, a result... or null. */
    holdsOf: checked(holdsOf),

    /** `session.query(...)` chains, with their entities, methods and the method that runs them. */
    findQueries: checked(findQueries),
    /** `execute()` calls on engines, connections, sessions and bound statements, with how parameters are passed. */
    findExecutions: checked(findExecutions),
    /** `joinedload(...)` and the other loader options, with their string or attribute paths. */
    findLoaderOptions: checked(findLoaderOptions),
    /** `event.listen(...)` and `@event.listens_for(...)`. */
    findEvents: checked(findEvents),

    /** Edit: add a column at the end of a class's body. */
    addColumn: checked(addColumn),
    /** Edit: add a relationship at the end of a class's body. */
    addRelationship: checked(addRelationship),
    /** Edit: remove a column nothing in its file reads. */
    removeColumn: checked(removeColumn),
    /** Edit: rename the table a class maps to. */
    setTableName: checked(setTableName),
  };
}

export default sqlalchemy;

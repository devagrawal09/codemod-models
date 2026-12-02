# @codemod-models/drizzle-1

A Drizzle ORM 1.x model for jssg codemods: tables and their columns, enums,
relations defined with `defineRelations`, clients, relational and builder
queries, and validator schemas. It knows Drizzle ORM 1.x and nothing else, and
uses only public jssg APIs.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { drizzle } from "@codemod-models/drizzle-1";

export default async function workflow() {
  await step(forEachFile({ include: ["src/**/*.ts"] }, (file) => {
    const root = parse(file).root();
    const { findQueries } = drizzle();
    // Queries that still filter with raw SQL instead of an object.
    for (const q of findQueries(root)) {
      if (q.config?.where?.rawNode) console.log(q.table, q.config.where.rawNode.text());
    }
  }));
}
```

## Versions

1.x covers 1.0 and its prereleases (`1.0.0-beta.*`, `1.0.0-rc.*`), which
already carry the 1.x APIs. The model is tested against 1.0.0-rc.3. A range
like `^1.0.0-beta.22` counts as 1.x.

## How it recognizes Drizzle

Only through imports from `drizzle-orm` and its entry points
(`drizzle-orm/pg-core`, `drizzle-orm/zod`, ...), named, aliased or as a
namespace. A table is found where `pgTable` (or `mysqlTable`, `sqliteTable`,
`singlestoreTable`, `cockroachTable`, `mssqlTable`) is called, through
`snakeCase.table` and `camelCase.table`, through a schema's `.table()` and
through a `pgTableCreator`'s function. `tableOf` follows an identifier to its
table across files, through barrels and `import * as schema`.

## Version check

Each helper first checks that the nearest `package.json` declaring
`drizzle-orm` puts the file on 1.x (the lockfile's installed version while the
range still accepts it, else the range's minimum). Otherwise it throws, naming
the file and the declared range. `drizzle({ checkVersion: false })` skips the
check. Unknown options throw.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findTables(node)` | Tables, each with `dialect`, `api` (`pgTable`, `pgTable.withRLS`, `schema.table`, `creator`, `casing.table`), `casing`, `name`, `dbName`, `schema`, `columnsNode`, `extraConfigNode` and `extraConfigForm`. |
| `tableOf(node)` | The table an identifier or `schema.users` names, in any workspace file. |
| `columnsOf(table)` | Columns with `key`, `type`, `dbName`, `methods`, `notNull`, `primaryKey`, `unique`, `hasDefault`, `references` and `viaSpreadNode`. |
| `columnOf(node)` | `{ table, column }` for `users.email`. |
| `findEnums(node)` | `pgEnum(...)` and `cockroachEnum(...)`, from a list or an object, with their `values`. |
| `findRelationDefinitions(node)` | `defineRelations(schema, (r) => ...)` and `defineRelationsPart(...)` calls, with their `tables` and each table's relations. |
| `findRelations(node)` | Each `r.one.users(...)` and `r.many.posts(...)` with `source`, `target`, `from` and `to` (columns, with `.through(...)`), `alias`, `optional` and `whereNode`. |
| `oppositeOf(relation)` | The relation back that gives a relation without `from` and `to` its columns: same `alias`, or the only one back without one. Throws when two could pair. |
| `findClients(node)` | `drizzle(...)` calls with their `module`, `form` (`url`, `config`, `mock`), `clientNode`, `connectionNode` and `relationsNode`. |
| `findQueries(node)` | `db.query.users.findMany(...)` and `findFirst`, with `table` and a `config` of `where` (`object` or `expression`, with its `RAW`), `orderBy` (`object` or `callback`), `columnsNode`, `extras` by name, `limitNode`, `offsetNode` and nested `with` configs. |
| `findBuilderQueries(node)` | `db.select().from(users)`, `insert`, `update`, `delete` and `$count`, with `op`, `table`, `methods`, `whereNode` and `joins`. |
| `findValidators(node)` | `createInsertSchema(users)` and its kin from `drizzle-orm/zod`, `/valibot`, `/typebox`, `/arktype` and `/effect-schema`. |
| `findApiCalls`, `apiOf`, `isApi` | Any Drizzle export by name and module. |

```ts
const { findRelations, oppositeOf } = drizzle();
// export const relations = defineRelations(schema, (r) => ({
//   users: { posts: r.many.posts() },
//   posts: { author: r.one.users({ from: r.posts.authorId, to: r.users.id }) },
// }));
const [toPosts, author] = findRelations(root);
toPosts;              // { kind: "many", source: "users", target: "posts", from: [], to: [] }
oppositeOf(toPosts);  // author: { from: [{ table: "posts", column: "authorId" }], to: [{ table: "users", column: "id" }] }
```

## Edit helpers

Each returns edits for `commitChanges()` and never commits.

| Helper | Does |
| --- | --- |
| `extraConfigToArray(table)` | The deprecated object form of indexes and constraints becomes the array form. |
| `addColumn(table, key, builder)` | Adds a column at the end. Throws when the key exists. |
| `removeColumn(table, column)` | Removes a column. Throws when something reads it. |
| `setTableDbName(table, dbName)` | Renames the table in the database, keeping its key. |

```ts
// before
export const users = snakeCase.table("users", { id: integer().primaryKey() });
// commitChanges(drizzle().addColumn(users, "bio", "text()"))
export const users = snakeCase.table("users", { id: integer().primaryKey(), bio: text() });
```

## Example

[`examples/check-relations`](examples/check-relations) lists relations that give
no `from` and `to` and have no relation back to take them from, which the
client would reject: `codemod run ./examples/check-relations`.

## Develop

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod npm test
npm run typecheck
```

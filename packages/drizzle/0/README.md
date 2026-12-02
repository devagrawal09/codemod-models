# @codemod-models/drizzle-0

A Drizzle ORM 0.x model for jssg codemods: tables and their columns, enums,
relations, clients, relational and builder queries, and validator schemas. It
knows Drizzle ORM 0.x and nothing else, and uses only public jssg APIs.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { drizzle } from "@codemod-models/drizzle-0";

export default async function workflow() {
  await step(forEachFile({ include: ["src/**/*.ts"] }, (file) => {
    const root = parse(file).root();
    const { findQueries } = drizzle();
    // Relational queries that load posts, wherever db and the schema come from.
    for (const q of findQueries(root)) {
      if (q.config?.with.some((w) => w.name === "posts")) console.log(q.table, q.node.text());
    }
  }));
}
```

## Versions

0.x is one major: Drizzle ORM has shipped every release since 2022 as 0.x
minors, with breaking changes inside them. The model is tested against 0.45,
the last 0.x line, and reads the APIs that 0.x projects still write: the
object form of a table's third argument, `relations()` with `fields` and
`references`, `where` and `orderBy` callbacks, and the separate validator
packages (`drizzle-zod`, `drizzle-valibot`, `drizzle-typebox`,
`drizzle-arktype`).

## How it recognizes Drizzle

Only through imports from `drizzle-orm`, its entry points (`drizzle-orm/pg-core`,
`drizzle-orm/postgres-js`, ...) and the validator packages, named, aliased or as a
namespace. A table is found where `pgTable` (or `mysqlTable`, `sqliteTable`,
`singlestoreTable`, `gelTable`) is called, through a `pgSchema`'s `.table()` and
through a `pgTableCreator`'s function. `tableOf` follows an identifier to its
table across files, through barrels and `import * as schema`.

## Version check

Each helper first checks that the nearest `package.json` declaring
`drizzle-orm` puts the file on 0.x (the lockfile's installed version while the
range still accepts it, else the range's minimum). Otherwise it throws, naming
the file and the declared range. `drizzle({ checkVersion: false })` skips the
check. Unknown options throw.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findTables(node)` | Tables, each with `dialect`, `api` (`pgTable`, `pgTable.withRLS`, `schema.table`, `creator`), `name`, `dbName`, `schema`, `columnsNode`, `extraConfigNode` and `extraConfigForm` (`array` or `object`). |
| `tableOf(node)` | The table an identifier or `schema.users` names, in any workspace file. |
| `columnsOf(table)` | Columns with `key`, `type` (`integer`, `text`, an enum), `dbName`, `methods`, `notNull`, `primaryKey`, `unique`, `hasDefault`, `references` and `viaSpreadNode` for columns spread in from a shared object. |
| `columnOf(node)` | `{ table, column }` for `users.email`. |
| `findEnums(node)` | `pgEnum(...)` declarations with their `values`. |
| `findRelationBlocks(node)` | `relations(table, ...)` calls with their relations. |
| `findRelations(node)` | Each `one(...)` and `many(...)` with `source`, `target`, `fields`, `references` and `relationName`. |
| `oppositeOf(relation)` | The relation on the target table that pairs with it (same `relationName`, or the only one back). Throws when two could pair. |
| `findClients(node)` | `drizzle(...)` calls with their `module` (the driver), `form` (`positional`, `config`, `mock`), `clientNode`, `connectionNode`, `schemaNode` and `casing`. |
| `findQueries(node)` | `db.query.users.findMany(...)` and `findFirst`, with `table` and a `config` of `where` (`callback` or `sql`), `orderBy` (`callback`, `array`, `single`), `columnsNode`, `extras`, `limitNode`, `offsetNode` and nested `with` configs. |
| `findBuilderQueries(node)` | `db.select().from(users)`, `insert`, `update`, `delete` and `$count`, with `op`, `table`, `methods`, `whereNode` and `joins`. |
| `findValidators(node)` | `createInsertSchema(users)` and its kin, with `library`, `module`, `tableNode` and `refineNode`. |
| `findApiCalls`, `apiOf`, `isApi` | Any Drizzle export by name and module. |

```ts
const { findTables, columnsOf, findRelations, oppositeOf } = drizzle();
// export const posts = pgTable("posts", { id: serial("id").primaryKey(), authorId: integer("author_id").notNull().references(() => users.id) });
const [posts] = findTables(root);       // { dialect: "pg", api: "pgTable", name: "posts", dbName: "posts" }
columnsOf(posts)[1];                     // { key: "authorId", dbName: "author_id", notNull: true, references: { table: "users", column: "id" } }
// export const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));
const [toPosts] = findRelations(root);   // { kind: "many", source: "users", target: "posts", fields: [] }
oppositeOf(toPosts);                     // posts.author: { kind: "one", fields: ["authorId"], references: ["id"] }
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
export const users = pgTable("users", { email: text("email") }, (t) => ({
  emailIdx: index("email_idx").on(t.email),
}));
// commitChanges(drizzle().extraConfigToArray(users))
export const users = pgTable("users", { email: text("email") }, (t) => [index("email_idx").on(t.email)]);
```

## Example

[`examples/extra-config-to-array`](examples/extra-config-to-array) moves every
table in a project to the array form: `codemod run ./examples/extra-config-to-array`.

## Develop

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod npm test
npm run typecheck
```

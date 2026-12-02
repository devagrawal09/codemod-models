# @codemod-models/drizzle-0-to-1

Migrates Drizzle ORM 0.x code to 1.x. It reads the code with
`@codemod-models/drizzle-0` and writes 1.x APIs, taking where the validators
live from `@codemod-models/drizzle-1`.

```sh
codemod run .                                       # in this directory, against a project on Drizzle ORM 0.x
codemod run . --param drizzleVersion=^1.0.0         # bump to another 1.x range (default ^1.0.0-rc.3)
```

The workflow rewrites the code while `package.json` still declares 0.x, then
bumps `drizzle-orm` (and `drizzle-kit`) and removes the validator packages. It
returns `leftForYou`, one message per file it couldn't rewrite (file, line and
why); that file is left as it was for that step. [GAPS.md](GAPS.md) lists what
it leaves and why.

Checked end to end: a migrated project of tables, two relations between the
same tables, a client with `casing` and queries with nested `with`, filters,
`orderBy` and `extras` runs on drizzle-orm 1.0.0-rc.3 with PGlite, and each
query returns the rows and relations it asked for.

## What it rewrites

| Step | 0.x | 1.x |
| --- | --- | --- |
| Relations | `relations(users, ({ many }) => ({ posts: many(posts) }))` | `defineRelationsPart({ users, posts }, (r) => ({ users: { posts: r.many.posts({ from: r.users.id, to: r.posts.authorId }) } }))`, the columns taken from the relation back; `optional: false` when every field is `notNull` |
| Clients | `drizzle(client, { schema, casing })` | `drizzle({ client, relations: { ...defineRelations(schema), ...schema.usersRelations } })`, one spread for each part the schema brings in |
| Filters | `where: (u, { and, eq, isNull }) => and(eq(u.name, "ada"), isNull(u.deletedAt))` | `where: { name: "ada", deletedAt: { isNull: true } }`; `or`, `not`, `inArray` and a column filtered twice become `OR`, `NOT`, `in` and `AND`; a value that isn't a literal stays under `eq`; anything else keeps its callback under `RAW` |
| Order | `orderBy: [desc(users.id), users.name]` | `orderBy: { id: "desc", name: "asc" }`; a callback stays as it is |
| Extras | `extras: (u, { sql }) => ({ lower: sql\`lower(...)\`.as("lower") })` | `extras: { lower: (u, { sql }) => sql\`lower(...)\` }` |
| Casing | `drizzle({ casing: "snake_case" })` with `pgTable(...)` | `snakeCase.table(...)`, `snakeCase.schema(...)`, and the casing as a creator's second argument |
| Validators | `from "drizzle-zod"` | `from "drizzle-orm/zod"`, and the same for valibot, typebox and arktype |

1.x processes each `defineRelationsPart` on its own, so a relation in one part
can't take its columns from a relation back in another. That's why every
relation gets explicit `from` and `to`, even where 0.x left them out.

```ts
// before (0.x)
export const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));
export const postsRelations = relations(posts, ({ one }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
}));
export const db = drizzle(postgres(url), { schema, logger: true });
const live = await db.query.users.findMany({ where: (u, { isNull }) => isNull(u.deletedAt), with: { posts: true } });

// after (1.x)
export const usersRelations = defineRelationsPart({ users, posts }, (r) => ({
  users: {
    posts: r.many.posts({ from: r.users.id, to: r.posts.authorId }),
  },
}));
export const postsRelations = defineRelationsPart({ posts, users }, (r) => ({
  posts: {
    author: r.one.users({ from: r.posts.authorId, to: r.users.id, optional: false }),
  },
}));
export const db = drizzle({ client: postgres(url), logger: true, relations: { ...defineRelations(schema), ...schema.usersRelations, ...schema.postsRelations } });
const live = await db.query.users.findMany({ where: { deletedAt: { isNull: true } }, with: { posts: true } });
```

## Helpers

`src/index.ts` exports the helpers so other workflows can compose them. Each
edit helper returns edits for `commitChanges()` and never commits; they throw,
naming the file and line, when a rewrite can't be done safely.

| Helper | Does |
| --- | --- |
| `migrateRelations(root)` | Each `relations()` block → `defineRelationsPart` of the same name, and the import. |
| `relationToV1(relation, r)`, `blockToV1(block, name)` | The 1.x text of one relation, or of a whole block. |
| `readRelationsParts(root)`, `readRelationTargets(root)` | The parts a file will hold after `migrateRelations`, and each table's relations by target, to pass to the next helpers. |
| `migrateClients(root, parts)` | `schema` and `casing` leave each client; `relations` comes in; a positional client moves into the config. |
| `relationsFor(schema, parts, name)` | The `relations` value for a client's schema expression. |
| `readCasings(root)` | The casings a file's clients set. |
| `migrateQueries(root, targets)` | `where`, `orderBy` and `extras` of relational queries, nested `with` too. |
| `toObjectFilter(condition, scope)`, `whereToV1`, `orderByToV1`, `extrasToV1` | One part of a query config, as 1.x text (or null). |
| `migrateCasing(root, casing)` | A client's casing onto the file's tables, schemas and creators. |
| `migrateValidatorImports(root)`, `VALIDATOR_MOVES` | Validator imports and re-exports into `drizzle-orm`. |
| `declaresDrizzle0(path)` | Whether the file's `package.json` puts it on 0.x. |

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { migrateQueries, readRelationTargets } from "@codemod-models/drizzle-0-to-1";

// Only the query filters, for a project that moves the rest by hand.
const read = await step("Read relations", forEachFile({ include: ["src/**/*.ts"] }, (file) => readRelationTargets(parse(file).root())));
const targets = Object.assign({}, ...read.outputs);
await step("Rewrite queries", forEachFile({ include: ["src/**/*.ts"] }, (file) => commitChanges(migrateQueries(parse(file).root(), targets))));
```

Each step of `workflow.ts` runs on its own, in order, so the imports one step
adds (`defineRelations`, `snakeCase`) never overlap with another's in one
commit.

## Tests

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod npm test
npm run typecheck
```

Every spec runs `workflow.ts` on an inline Drizzle 0.45 project and compares the
files it leaves.

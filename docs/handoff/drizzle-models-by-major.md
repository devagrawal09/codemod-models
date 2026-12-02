# Handoff: Drizzle models by major

## Goal

Drizzle ORM framework models for jssg in the public monorepo
github.com/devagrawal09/codemod-models, one package per major plus a migration
between them, following the repo's CONVENTIONS (in
/mnt/project-files/framework-models/CONVENTIONS.md). Dev asked for it ("please do",
"Start now, no tasks"); no Tasks-page rows were made.

## Done (all on main, nothing pending)

Commit 289633c "Add Drizzle ORM models: drizzle-0, drizzle-1 and the drizzle-0-to-1
migration", authored Dev Agrawal, no attribution:
https://github.com/devagrawal09/codemod-models/commit/289633c

| Package | Folder | Covers | Specs |
| --- | --- | --- | --- |
| `@codemod-models/drizzle-0` | `packages/drizzle/0` | 0.x, tested on 0.45: tables (pg, mysql, sqlite, singlestore, gel; pgSchema.table, creators, withRLS), columns, enums, `relations()` + `oppositeOf`, clients, relational and builder queries, drizzle-zod/valibot/typebox/arktype, edits (`extraConfigToArray`, `addColumn`, `removeColumn`, `setTableDbName`) | 63 |
| `@codemod-models/drizzle-1` | `packages/drizzle/1` | 1.x incl. betas/RCs, tested on 1.0.0-rc.3 (codemod-app's version): same, plus `defineRelations`/`defineRelationsPart`, object filters with `RAW`, `orderBy` objects, named extras, `snakeCase.table`/`camelCase.table`, cockroach + mssql, `drizzle-orm/zod` etc. | 68 |
| `@codemod-models/drizzle-0-to-1` | `packages/drizzle/0-to-1` | Workflow (codemod.yaml + workflow.ts) and exported helpers: relations → `defineRelationsPart` with explicit from/to; clients get `relations: { ...defineRelations(schema), ...parts }`; where → object filters (RAW fallback); orderBy → object; extras split by name; client casing → `snakeCase.table` etc.; validator imports → `drizzle-orm/*`; bumps drizzle-orm/drizzle-kit, removes validator packages. Returns `leftForYou`. | 23 |

- Examples with specs: `packages/drizzle/0/examples/extra-config-to-array`,
  `packages/drizzle/1/examples/check-relations`.
- README.md and GAPS.md in each package; root README tables list all three.
- Migration output verified at runtime on drizzle-orm 1.0.0-rc.3 + PGlite (relations
  merged with parts, nested `with`, filters, orderBy, extras, snakeCase tables).
  The scratch project is gone with the session; recreate it as below if needed.
- Fixed on the way: `addColumn` on a one-line table in both models (jssg `insertAfter`
  drops the comma when none follows); same issue in the casing step for creators.

## Not done

- Not published to npm (no package in the repo is yet).
- The migration has not been run on codemod-app itself (it's already on 1.0.0-rc.3,
  so only the models apply there).
- No GitHub Actions for this repo's specs.

## Decisions waiting on Dev

None blocking. One open choice: whether 0.x should stay a single model. Pick: yes,
since Drizzle shipped every pre-1.0 release as a 0.x minor and the README explains it.
The alternative (drizzle-0-44, drizzle-0-45...) would split by minor, against the
"by major" rule.

## Resume

```bash
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
git clone -b engine/2.1 https://github.com/codemod/codemod ../codemod
(cd ../codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd ../codemod && cargo build -p codemod --bin codemod)
npm install
for p in 0 1 0-to-1; do (cd packages/drizzle/$p && npx tsc --noEmit -p . && CODEMOD_BINARY=../../../../codemod/target/debug/codemod node --test "tests/**/*.test.ts"); done
```

Run the migration on a project: `codemod run packages/drizzle/0-to-1 --target <app>`
(optional `--param drizzleVersion=^1.0.0`).

Runtime check (recreate): in a scratch dir, `npm i drizzle-orm@1.0.0-rc.3
@electric-sql/pglite`, run the workflow on a small 0.x project using
`drizzle-orm/pglite`, then create the tables with `db.execute(sql\`create table ...\`)`
and run the migrated queries.

## Known gaps (also in each GAPS.md)

- `db.query.x.findMany` is found by shape; the receiver isn't proven a Drizzle client.
- A table's schema key is assumed to be its const name (re-exports under another name).
- Unused imports (`and`, `eq`, `pgTable`) stay after the rewrite.
- A partial `and()` with one non-object part keeps the whole condition under `RAW`.
- `orderBy` naming another table's column becomes `() => [...]`, which inside nested
  `with` may not order as intended.
- Left for the user with file:line: relation with no fields and nothing back;
  `withRLS` table under a client casing; clients with different casings (stops early);
  extras callback not returning an object literal.
- Migration steps run one by one so `ensureImport` edits never overlap in a commit.

## Where things live

- Code: github.com/devagrawal09/codemod-models, `packages/drizzle/{0,1,0-to-1}` on main.
- This doc: /mnt/project-files/handoff/drizzle-models-by-major.md, and
  `docs/handoff/drizzle-models-by-major.md` in codemod-models.
- Working notes: /mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RPjJcL3ZkH4XFj5NoULqN27/working-notes.md
- Conventions: /mnt/project-files/framework-models/CONVENTIONS.md
- CLI under test: codemod/codemod `engine/2.1` (local build was at 4a97270).

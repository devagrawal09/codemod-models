# @codemod-models/mongoose-6-to-8

Reads Mongoose 6 model facts, asks the independent Mongoose 8 model for edits, and applies them in workflow.ts through public `commitChanges()`. No dependency bumps.

## Public API

- `planMigration(root, options?) → MigrationPlan`: plan edits and typed findings without committing.
- `migrateText(root, options?) → string | null`: compatibility/test transform returning replacement text, never writing files.
- `MigrationOptions`, `MigrationIssue` (code, message, source location), `MigrationPlan` (edits and issues). See the v6 model's README for the related `Location`, `InspectOptions`, and `QueryFact` types.

## Migration policy

- Skips packages that declare a Mongoose version other than 6. The workflow still accepts source trees without a Mongoose dependency declaration.
- Converts selected model/query calls with a terminal two-parameter synchronous arrow callback in an already-async function, including simple query chains ending in `.exec(callback)`. The generated continuation passes error or result once and does not catch callback exceptions. The outer promise now completes after query execution; review callers that depend on earlier completion. Nonterminal statements, callback references, synchronous functions, and advanced forms get TODOs.
- Leaves `create()` callbacks with multiple preceding arguments for review: Mongoose 6 can pass multiple documents as separate callback arguments, unlike the Mongoose 8 promise.
- Rewrites awaited, result-discarded `document.remove()` on a directly constructed, locally bound model instance or `Model.remove(nonEmptyKnownFilter, {single:true})` on a locally proven model. Requires a static schema with no recognized conflicting middleware/plugins. Default multi-delete, escaping/consumed results, custom methods, inferred assignment bindings, and opaque schemas are flagged. Review global plugins, external middleware and database policies.
- Default run flags implicit `strictQuery` because Mongoose 6 inherits effective `strict` (often true) and Mongoose 8 defaults to false. Explicit policy stays unchanged. Once you have checked no global override or schema composition affects a schema, pass `--param assumeNoGlobalStrictQueryOverride=true` or `planMigration(root,{assumeNoGlobalStrictQueryOverride:true})` to stamp the locally effective literal.
- Flags removed methods, remove middleware, connection callbacks, and legacy result/overwrite options where attributable. Dynamic receiver and plugin coverage is incomplete. Not a full Mongoose/driver upgrade.

See the [Mongoose 7 guide](https://mongoosejs.com/docs/migrating_to_7.html) and [Mongoose 8 guide](https://mongoosejs.com/docs/8.x/docs/migrating_to_8.html).

## Run

Run from this package directory against a checkout:

```sh
codemod workflow run -w . --target /path/to/checkout --no-interactive
```

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests cover fixture rewrites and run the workflow again on the migrated tree to check idempotence.

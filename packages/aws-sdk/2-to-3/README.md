# @codemod-models/aws-sdk-2-to-3

Migration reads the v2 model and creates edits only with the v3 model. The native `workflow.ts` commits the returned edits. No dependency install, cloud access or manifest change is performed by the migration.

### Public API

- `planMigration(root) → MigrationPlan`: return node-bound edits plus typed `Finding` records.
- `migrateText(root) → string | null`: compatibility function that returns preview text; never writes.
- `MigrationPlan`: `edits` and `findings`. `Finding`: file, message, and optional source `Location` from the v2 model. See the [v2 model](../2/README.md) and [v3 model](../3/README.md) for the independent fact and target edit APIs.

### Migration policy

- Supports whole-file conversion when all uses of one v2 import can be proven safe: simple S3 and DynamoDB DocumentClient constructors and supported direct `.promise()` operations. Preserves ESM/CJS form, avoids binding collisions, translates `s3ForcePathStyle`, and opts DocumentClient into `removeUndefinedValues: true` to retain v2 omission behavior.
- An unsupported attributed file emits a read-only workflow finding and is not rewritten. This includes explicitly supplied credentials, global config, nontrivial client options, retry configuration, unproven scope/escape, pagination/waiters, callback operations, streaming download/managed upload and unsupported services. Cross-file construction may be found by the inventory but is not rewritten across modules.
- Review target SDK dependencies and runtime support before running code. This is intentionally not a wire-serialization or behavior-equivalence proof for AWS services.

See AWS's [migration guide](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/migrating.html) and [DocumentClient guide](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/migrate-dynamodb-doc-client.html).

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures check preview output and run the native workflow twice to verify idempotence.

# @codemod-models/aws-sdk-resource-names-report

Read-only analysis built on the separate [v2](../aws-sdk/2/README.md) and [v3](../aws-sdk/3/README.md) model APIs. Reports use both majors so mixed SDK repositories need no separate execution. It neither imports nor executes migration policy.

### Public API

- `reportResourceNames(root, options?) → ResourceFinding[]`: deterministic findings per file; project semantic resolution is optional. Native workflow enables it and emits a per-file report.
- `ResourceFinding`: SDK major, bucket/table kind, static `name` or `null`, operation and exact model `Location`. Uses the v2 model's `ReadOptions`/location interface, and both models' type-compatible `OperationFact` and `ResourceFact`.

Scope includes known SDK receiver and inline input forms, direct S3 `Bucket`/ordinary `CopySource`, DynamoDB `TableName` and literal table keys in batch and transaction inputs. Unsupported expressions, aliases of input objects, global CLI/IaC names, environment values and runtime-generated tables aren't resolved. Dynamic names remain `null`; no project or network execution, credential access or source modification.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures compare source bytes and structured findings.

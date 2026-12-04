# @codemod-models/aws-sdk-lib-dynamodb-3

The DynamoDB document client: the commands that write, delete and read items.

`awsSdkLibDynamodb().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `PutCommand`, `UpdateCommand`, `BatchWriteCommand`, `TransactWriteCommand` are `db-write`; `DeleteCommand` is `db-delete`; `GetCommand`, `QueryCommand`, `ScanCommand`, `BatchGetCommand`, `TransactGetCommand` are `db-read`; `ExecuteStatementCommand`, `BatchExecuteStatementCommand`, `ExecuteTransactionCommand` are `db-raw`. The same methods of `DynamoDBDocument.from(client)` are listed too.
- **Sinks**: the `Statement` of `ExecuteStatementCommand` (PartiQL, `sql`; `Parameters` are bound); the expression strings of `QueryCommand`, `ScanCommand`, `UpdateCommand`, `PutCommand`, `DeleteCommand` (`nosql`; values belong in `ExpressionAttributeValues`).
- Verified against @aws-sdk/lib-dynamodb 3.1185.0 (`dist-types/commands`, `dist-types/DynamoDBDocument.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `@aws-sdk/lib-dynamodb`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1185.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

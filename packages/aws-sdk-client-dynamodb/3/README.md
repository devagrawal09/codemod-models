# @codemod-models/aws-sdk-client-dynamodb-3

The DynamoDB client: the commands that write, delete and read items and tables.

`awsSdkClientDynamodb().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `PutItemCommand`, `UpdateItemCommand`, `BatchWriteItemCommand`, `TransactWriteItemsCommand`, `CreateTableCommand`, `UpdateTableCommand`, `StartBulkPutItemsCommand` are `db-write`; `DeleteItemCommand`, `DeleteTableCommand` are `db-delete`; `GetItemCommand`, `QueryCommand`, `ScanCommand`, `BatchGetItemCommand`, `TransactGetItemsCommand` are `db-read`; `ExecuteStatementCommand`, `BatchExecuteStatementCommand`, `ExecuteTransactionCommand` are `db-raw`. The action is where the command is made. The same methods of `new DynamoDB()` (`putItem`, `deleteItem`, ...) are listed too.
- **Sinks**: the `Statement` of `ExecuteStatementCommand` (PartiQL, `sql`; `Parameters` are bound); the expression strings of `QueryCommand`, `ScanCommand`, `UpdateItemCommand`, `PutItemCommand`, `DeleteItemCommand` (`nosql`; values belong in `ExpressionAttributeValues`). The statements inside `BatchExecuteStatementCommand` and `ExecuteTransactionCommand` sit in an array the argument grammar cannot name.
- Verified against @aws-sdk/client-dynamodb 3.1185.0 (`dist-types/commands`, `dist-types/DynamoDB.d.ts`, `dist-types/models/models_0.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `@aws-sdk/client-dynamodb`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1185.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

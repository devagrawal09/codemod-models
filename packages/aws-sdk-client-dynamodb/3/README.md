# @codemod-models/aws-sdk-client-dynamodb-3

The DynamoDB client: the commands that write, delete and read items and tables.

`awsSdkClientDynamodb().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `PutItemCommand`, `UpdateItemCommand`, `BatchWriteItemCommand`, `TransactWriteItemsCommand`, `ExecuteStatementCommand`, `CreateTableCommand` are `db-write`; `DeleteItemCommand`, `DeleteTableCommand` are `db-delete`; `GetItemCommand`, `QueryCommand`, `ScanCommand`, `BatchGetItemCommand` are `db-read`. The action is where the command is made.
- **Sinks**: the statement of `ExecuteStatementCommand` and `BatchExecuteStatementCommand` (PartiQL, `sql`).

It knows only `@aws-sdk/client-dynamodb`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1184.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

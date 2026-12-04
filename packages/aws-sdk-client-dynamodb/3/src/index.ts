import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@aws-sdk/client-dynamodb",
    ecosystem: "npm",
    modules: [
      "@aws-sdk/client-dynamodb"
    ],
    modeledFor: "3.x"
  },
  actions: [
    {
      api: "PutItemCommand",
      kind: "db-write"
    },
    {
      api: "UpdateItemCommand",
      kind: "db-write"
    },
    {
      api: "BatchWriteItemCommand",
      kind: "db-write"
    },
    {
      api: "TransactWriteItemsCommand",
      kind: "db-write"
    },
    {
      api: "CreateTableCommand",
      kind: "db-write"
    },
    {
      api: "UpdateTableCommand",
      kind: "db-write"
    },
    {
      api: "DeleteItemCommand",
      kind: "db-delete"
    },
    {
      api: "DeleteTableCommand",
      kind: "db-delete"
    },
    {
      api: "GetItemCommand",
      kind: "db-read"
    },
    {
      api: "QueryCommand",
      kind: "db-read"
    },
    {
      api: "ScanCommand",
      kind: "db-read"
    },
    {
      api: "BatchGetItemCommand",
      kind: "db-read"
    },
    {
      api: "TransactGetItemsCommand",
      kind: "db-read"
    },
    {
      api: "ExecuteStatementCommand",
      kind: "db-raw",
      statement: {
        arg: 0,
        option: "Statement"
      }
    }
  ],
  sinks: [
    {
      api: "ExecuteStatementCommand",
      kind: "sql",
      args: [
        {
          arg: 0,
          option: "Statement"
        }
      ]
    }
  ],
  inert: [
    "DynamoDBClient",
    "DynamoDB",
    "DynamoDBClient().send"
  ]
};

/**
 * @aws-sdk/client-dynamodb. A request is a command object sent with `client.send(new PutItemCommand(input))`.
 * The command's class says what it does.
 */
export function awsSdkClientDynamodb() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default awsSdkClientDynamodb;

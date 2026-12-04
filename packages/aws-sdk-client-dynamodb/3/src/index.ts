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
      api: "StartBulkPutItemsCommand",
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
    },
    {
      api: "BatchExecuteStatementCommand",
      kind: "db-raw"
    },
    {
      api: "ExecuteTransactionCommand",
      kind: "db-raw"
    },
    {
      api: "DynamoDB().putItem",
      kind: "db-write"
    },
    {
      api: "DynamoDB().updateItem",
      kind: "db-write"
    },
    {
      api: "DynamoDB().batchWriteItem",
      kind: "db-write"
    },
    {
      api: "DynamoDB().transactWriteItems",
      kind: "db-write"
    },
    {
      api: "DynamoDB().createTable",
      kind: "db-write"
    },
    {
      api: "DynamoDB().updateTable",
      kind: "db-write"
    },
    {
      api: "DynamoDB().deleteItem",
      kind: "db-delete"
    },
    {
      api: "DynamoDB().deleteTable",
      kind: "db-delete"
    },
    {
      api: "DynamoDB().getItem",
      kind: "db-read"
    },
    {
      api: "DynamoDB().query",
      kind: "db-read"
    },
    {
      api: "DynamoDB().scan",
      kind: "db-read"
    },
    {
      api: "DynamoDB().batchGetItem",
      kind: "db-read"
    },
    {
      api: "DynamoDB().transactGetItems",
      kind: "db-read"
    },
    {
      api: "DynamoDB().executeStatement",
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
      ],
      note: "PartiQL; Parameters are bound"
    },
    {
      api: "DynamoDB().executeStatement",
      kind: "sql",
      args: [
        {
          arg: 0,
          option: "Statement"
        }
      ],
      note: "PartiQL; Parameters are bound"
    },
    {
      api: "QueryCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "KeyConditionExpression"
        },
        {
          arg: 0,
          option: "FilterExpression"
        }
      ],
      note: "values belong in ExpressionAttributeValues"
    },
    {
      api: "ScanCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "FilterExpression"
        }
      ],
      note: "values belong in ExpressionAttributeValues"
    },
    {
      api: "UpdateItemCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "UpdateExpression"
        },
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ],
      note: "values belong in ExpressionAttributeValues"
    },
    {
      api: "PutItemCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    },
    {
      api: "DeleteItemCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    },
    {
      api: "DynamoDB().query",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "KeyConditionExpression"
        },
        {
          arg: 0,
          option: "FilterExpression"
        }
      ],
      note: "values belong in ExpressionAttributeValues"
    },
    {
      api: "DynamoDB().scan",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "FilterExpression"
        }
      ],
      note: "values belong in ExpressionAttributeValues"
    },
    {
      api: "DynamoDB().updateItem",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "UpdateExpression"
        },
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ],
      note: "values belong in ExpressionAttributeValues"
    },
    {
      api: "DynamoDB().putItem",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    },
    {
      api: "DynamoDB().deleteItem",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    }
  ],
  inert: [
    "DynamoDBClient",
    "DynamoDB",
    "DynamoDBClient().send",
    "DynamoDBClient().destroy"
  ]
};

/**
 * @aws-sdk/client-dynamodb. A request is a command object sent with `client.send(new PutItemCommand(input))`,
 * or a method of the aggregated `new DynamoDB()` client. The command's class says what it does.
 */
export function awsSdkClientDynamodb() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default awsSdkClientDynamodb;

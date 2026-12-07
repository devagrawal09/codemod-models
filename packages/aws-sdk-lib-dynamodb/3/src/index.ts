import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@aws-sdk/lib-dynamodb",
    ecosystem: "npm",
    modules: [
      "@aws-sdk/lib-dynamodb"
    ],
    modeledFor: "3.x"
  },
  types: {
    "DynamoDBDocument.from()": [
      "DynamoDBDocument"
    ],
    "DynamoDBDocumentClient.from()": [
      "DynamoDBDocumentClient"
    ]
  },
  actions: [
    {
      api: "PutCommand",
      kind: "db-write"
    },
    {
      api: "UpdateCommand",
      kind: "db-write"
    },
    {
      api: "BatchWriteCommand",
      kind: "db-write"
    },
    {
      api: "TransactWriteCommand",
      kind: "db-write"
    },
    {
      api: "DeleteCommand",
      kind: "db-delete"
    },
    {
      api: "GetCommand",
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
      api: "BatchGetCommand",
      kind: "db-read"
    },
    {
      api: "TransactGetCommand",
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
      api: "DynamoDBDocument.from().put",
      kind: "db-write"
    },
    {
      api: "DynamoDBDocument.from().update",
      kind: "db-write"
    },
    {
      api: "DynamoDBDocument.from().batchWrite",
      kind: "db-write"
    },
    {
      api: "DynamoDBDocument.from().transactWrite",
      kind: "db-write"
    },
    {
      api: "DynamoDBDocument.from().delete",
      kind: "db-delete"
    },
    {
      api: "DynamoDBDocument.from().get",
      kind: "db-read"
    },
    {
      api: "DynamoDBDocument.from().query",
      kind: "db-read"
    },
    {
      api: "DynamoDBDocument.from().scan",
      kind: "db-read"
    },
    {
      api: "DynamoDBDocument.from().batchGet",
      kind: "db-read"
    },
    {
      api: "DynamoDBDocument.from().transactGet",
      kind: "db-read"
    },
    {
      api: "DynamoDBDocument.from().executeStatement",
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
      api: "DynamoDBDocument.from().executeStatement",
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
      api: "UpdateCommand",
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
      api: "PutCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    },
    {
      api: "DeleteCommand",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    },
    {
      api: "DynamoDBDocument.from().query",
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
      api: "DynamoDBDocument.from().scan",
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
      api: "DynamoDBDocument.from().update",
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
      api: "DynamoDBDocument.from().put",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "ConditionExpression"
        }
      ]
    },
    {
      api: "DynamoDBDocument.from().delete",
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
    "DynamoDBDocumentClient",
    "DynamoDBDocumentClient.from",
    "DynamoDBDocumentClient.from().send",
    "DynamoDBDocument",
    "DynamoDBDocument.from"
  ]
};

/**
 * @aws-sdk/lib-dynamodb. `DynamoDBDocumentClient.from(client)` sends commands such as `new PutCommand(input)`
 * with plain JavaScript values; `DynamoDBDocument.from(client)` has the same commands as methods (`put`, `delete`, ...).
 */
export function awsSdkLibDynamodb() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default awsSdkLibDynamodb;

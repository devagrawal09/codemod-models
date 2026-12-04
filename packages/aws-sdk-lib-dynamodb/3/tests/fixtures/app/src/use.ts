import * as lib from "@aws-sdk/lib-dynamodb";

export async function use(a: any, b: any, c: any) {
  new lib.ExecuteStatementCommand(a, b, c);
  const v1_0 = lib.DynamoDBDocument.from(a);
  v1_0.executeStatement(a, b, c);
  new lib.QueryCommand(a, b, c);
  new lib.ScanCommand(a, b, c);
  new lib.UpdateCommand(a, b, c);
  new lib.PutCommand(a, b, c);
  new lib.DeleteCommand(a, b, c);
  const v7_0 = lib.DynamoDBDocument.from(a);
  v7_0.query(a, b, c);
  const v8_0 = lib.DynamoDBDocument.from(a);
  v8_0.scan(a, b, c);
  const v9_0 = lib.DynamoDBDocument.from(a);
  v9_0.update(a, b, c);
  const v10_0 = lib.DynamoDBDocument.from(a);
  v10_0.put(a, b, c);
  const v11_0 = lib.DynamoDBDocument.from(a);
  v11_0.delete(a, b, c);
  new lib.BatchWriteCommand(a, b, c);
  new lib.TransactWriteCommand(a, b, c);
  new lib.GetCommand(a, b, c);
  new lib.BatchGetCommand(a, b, c);
  new lib.TransactGetCommand(a, b, c);
  new lib.BatchExecuteStatementCommand(a, b, c);
  new lib.ExecuteTransactionCommand(a, b, c);
  const v19_0 = lib.DynamoDBDocument.from(a);
  v19_0.batchWrite(a, b, c);
  const v20_0 = lib.DynamoDBDocument.from(a);
  v20_0.transactWrite(a, b, c);
  const v21_0 = lib.DynamoDBDocument.from(a);
  v21_0.get(a, b, c);
  const v22_0 = lib.DynamoDBDocument.from(a);
  v22_0.batchGet(a, b, c);
  const v23_0 = lib.DynamoDBDocument.from(a);
  v23_0.transactGet(a, b, c);
}

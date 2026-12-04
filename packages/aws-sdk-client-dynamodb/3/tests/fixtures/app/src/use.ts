import * as lib from "@aws-sdk/client-dynamodb";

export async function use(a: any, b: any, c: any) {
  new lib.ExecuteStatementCommand(a, b, c);
  new lib.PutItemCommand(a, b, c);
  new lib.UpdateItemCommand(a, b, c);
  new lib.BatchWriteItemCommand(a, b, c);
  new lib.TransactWriteItemsCommand(a, b, c);
  new lib.CreateTableCommand(a, b, c);
  new lib.UpdateTableCommand(a, b, c);
  new lib.DeleteItemCommand(a, b, c);
  new lib.DeleteTableCommand(a, b, c);
  new lib.GetItemCommand(a, b, c);
  new lib.QueryCommand(a, b, c);
  new lib.ScanCommand(a, b, c);
  new lib.BatchGetItemCommand(a, b, c);
  new lib.TransactGetItemsCommand(a, b, c);
}

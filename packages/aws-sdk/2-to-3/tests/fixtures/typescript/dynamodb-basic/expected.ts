import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "us-east-1" }), { marshallOptions: { removeUndefinedValues: true } });
export async function read(id: string) {
  const out = await doc.send(new GetCommand({ TableName: "items", Key: { id } }));
  return out.Item;
}

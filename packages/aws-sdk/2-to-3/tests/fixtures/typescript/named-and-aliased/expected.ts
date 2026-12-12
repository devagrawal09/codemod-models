import { S3Client as S3ClientV3, HeadBucketCommand } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand as PutCommandV3 } from "@aws-sdk/lib-dynamodb";

const bucket = new S3ClientV3({});
const table = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const PutCommand = "already taken";
const S3Client = "already taken";

export async function run() {
  await bucket.send(new HeadBucketCommand({ Bucket: "assets" }));
  await table.send(new PutCommandV3({ TableName: "items", Item: { id: "first" } }));
}

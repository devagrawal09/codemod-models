import { S3 as Buckets, DynamoDB as Tables } from 'aws-sdk';

const bucket = new Buckets();
const table = new Tables.DocumentClient();
const PutCommand = "already taken";
const S3Client = "already taken";

export async function run() {
  await bucket.headBucket({ Bucket: "assets" }).promise();
  await table.put({ TableName: "items", Item: { id: "first" } }).promise();
}

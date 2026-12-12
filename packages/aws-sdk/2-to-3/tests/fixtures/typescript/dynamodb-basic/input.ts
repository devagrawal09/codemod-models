import * as AWS from 'aws-sdk';

const doc = new AWS.DynamoDB.DocumentClient({ region: "us-east-1" });
export async function read(id: string) {
  const out = await doc.get({ TableName: "items", Key: { id } }).promise();
  return out.Item;
}

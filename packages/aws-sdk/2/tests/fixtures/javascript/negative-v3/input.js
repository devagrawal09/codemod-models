import { S3Client } from '@aws-sdk/client-s3';
const client = new S3Client({});
client.send(new UnrelatedCommand({Bucket:'ignore'}));

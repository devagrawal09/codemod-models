import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
const client = new S3Client({});
function helper(client){ return client.send(new PutObjectCommand({Bucket:'not-attributed'})); }

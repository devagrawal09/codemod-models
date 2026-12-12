import {S3Client, PutObjectCommand as Put} from '@aws-sdk/client-s3';
const client = new S3Client({credentials: {secretAccessKey:'FAKE_VALUE_NEVER_IN_REPORT'}});
client.send(new Put({Bucket:'images', Key:'one'}));

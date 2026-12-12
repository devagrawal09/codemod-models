import { S3 } from 'aws-sdk';
const s3 = new S3();
s3.waitFor('bucketExists',{Bucket:'wait-demo'});
s3.listObjectsV2({Bucket:'page-demo'}).eachPage(next);

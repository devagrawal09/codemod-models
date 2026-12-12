import {S3Client,paginateListObjectsV2,waitUntilBucketExists} from '@aws-sdk/client-s3';
const client = new S3Client({});
paginateListObjectsV2({client},{Bucket:'pages'});
waitUntilBucketExists({client,maxWaitTime:2},{Bucket:envBucket});

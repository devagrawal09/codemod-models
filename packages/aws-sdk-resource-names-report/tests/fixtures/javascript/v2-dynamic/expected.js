import AWS from 'aws-sdk';
const s3=new AWS.S3();
s3.putObject({Bucket: envBucket}).promise();

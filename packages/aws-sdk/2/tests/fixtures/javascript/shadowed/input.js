import AWS from 'aws-sdk';
const s3 = new AWS.S3();
function helper(s3){ return s3.putObject({Bucket:'not-attributed'}); }

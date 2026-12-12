import AWS from 'aws-sdk';
const s3 = new AWS.S3({credentials:getCredentials()});
await s3.putObject({Bucket:'skip'}).promise();

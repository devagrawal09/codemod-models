import AWS from 'aws-sdk';
const storage=new AWS.S3({region:'us-east-1',credentials:{accessKeyId:'FAKE_VALUE_NEVER_IN_REPORT'}});
export const result=storage.putObject({Bucket:'dev-demo',Key:'greet'}).promise();

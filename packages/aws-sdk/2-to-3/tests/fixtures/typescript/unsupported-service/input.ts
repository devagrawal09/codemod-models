import AWS from "aws-sdk";
const s3 = new AWS.S3();
const sqs = new AWS.SQS();
s3.headBucket({ Bucket: "assets" }).promise();
sqs.listQueues().promise();

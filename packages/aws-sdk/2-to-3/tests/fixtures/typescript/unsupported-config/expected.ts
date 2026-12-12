import AWS from "aws-sdk";
AWS.config.update({ region: "us-east-1" });
const s3 = new AWS.S3({ signatureVersion: "v4" });
s3.headBucket({ Bucket: "assets" }).promise();

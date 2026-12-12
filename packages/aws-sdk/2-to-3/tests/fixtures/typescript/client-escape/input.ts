import AWS from "aws-sdk";
const s3 = new AWS.S3();
export const client = s3;
s3.headBucket({ Bucket: "assets" }).promise();

import AWS from "aws-sdk";
const s3 = new AWS.S3();
s3.headBucket({ Bucket: "assets" }).promise();
s3.deleteObject({ Bucket: "assets", Key: "file" }, (error) => console.error(error));

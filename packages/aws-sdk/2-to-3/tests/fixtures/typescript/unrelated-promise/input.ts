import Other from "other-sdk";
const s3 = new Other.S3();
const out = s3.headBucket({ Bucket: "test" }).promise();
const text = "new AWS.S3().listBuckets().promise()";

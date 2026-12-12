import AWS from "aws-sdk";
const s3 = new AWS.S3();
s3.headBucket({ Bucket: "assets" }).promise();
function local(s3: any) {
  return s3.headBucket({ Bucket: "elsewhere" }).promise();
}

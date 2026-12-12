import AWS from "aws-sdk";
const s3 = new AWS.S3();
export async function download() {
  const object = await s3.getObject({ Bucket: "assets", Key: "file" }).promise();
  return object.Body?.toString("utf8");
}

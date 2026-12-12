import AWS from "aws-sdk";

const s3 = new AWS.S3({ region: "us-west-2", s3ForcePathStyle: true });
export async function write(Body: string) {
  await s3.putObject({ Bucket: "assets", Key: "notes.txt", Body }).promise();
  return s3.listBuckets().promise();
}

import { S3Client, ListBucketsCommand, PutObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({ region: "us-west-2", forcePathStyle: true });
export async function write(Body: string) {
  await s3.send(new PutObjectCommand({ Bucket: "assets", Key: "notes.txt", Body }));
  return s3.send(new ListBucketsCommand({}));
}

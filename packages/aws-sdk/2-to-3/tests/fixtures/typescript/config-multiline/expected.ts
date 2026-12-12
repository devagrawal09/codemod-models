import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
const client = new S3Client({
  region: "us-east-1",
  // Local tests speak only path-style.
  forcePathStyle: true,
});
export const inspect = () => client.send(new ListObjectsV2Command({
  Bucket: "assets",
  // Preserve prefix filtering.
  Prefix: "tmp/",
}));

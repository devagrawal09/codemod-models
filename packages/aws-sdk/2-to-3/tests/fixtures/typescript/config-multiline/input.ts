import AWS from "aws-sdk";
const client = new AWS.S3({
  region: "us-east-1",
  // Local tests speak only path-style.
  "s3ForcePathStyle": true,
});
export const inspect = () => client.listObjectsV2({
  Bucket: "assets",
  // Preserve prefix filtering.
  Prefix: "tmp/",
}).promise();

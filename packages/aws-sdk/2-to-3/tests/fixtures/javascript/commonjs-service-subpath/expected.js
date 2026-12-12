const { S3Client, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const client = new S3Client({ endpoint: "http://localhost:4566" });
exports.remove = (key) => client.send(new DeleteObjectCommand({ Bucket: "tmp", Key: key }));

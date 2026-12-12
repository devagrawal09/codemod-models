const Buckets = require("aws-sdk/clients/s3");
const client = new Buckets({ endpoint: "http://localhost:4566" });
exports.remove = (key) => client.deleteObject({ Bucket: "tmp", Key: key }).promise();

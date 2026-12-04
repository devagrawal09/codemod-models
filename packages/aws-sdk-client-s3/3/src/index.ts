import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@aws-sdk/client-s3",
    ecosystem: "npm",
    modules: [
      "@aws-sdk/client-s3"
    ],
    modeledFor: "3.x"
  },
  actions: [
    {
      api: "PutObjectCommand",
      kind: "fs-write"
    },
    {
      api: "CopyObjectCommand",
      kind: "fs-write"
    },
    {
      api: "CreateBucketCommand",
      kind: "fs-write"
    },
    {
      api: "CreateMultipartUploadCommand",
      kind: "fs-write"
    },
    {
      api: "UploadPartCommand",
      kind: "fs-write"
    },
    {
      api: "CompleteMultipartUploadCommand",
      kind: "fs-write"
    },
    {
      api: "DeleteObjectCommand",
      kind: "fs-delete"
    },
    {
      api: "DeleteObjectsCommand",
      kind: "fs-delete"
    },
    {
      api: "DeleteBucketCommand",
      kind: "fs-delete"
    },
    {
      api: "PutObjectAclCommand",
      kind: "admin"
    },
    {
      api: "PutBucketAclCommand",
      kind: "admin"
    },
    {
      api: "PutBucketPolicyCommand",
      kind: "admin"
    },
    {
      api: "DeleteBucketPolicyCommand",
      kind: "admin"
    },
    {
      api: "PutPublicAccessBlockCommand",
      kind: "admin"
    },
    {
      api: "DeletePublicAccessBlockCommand",
      kind: "admin"
    },
    {
      api: "PutBucketCorsCommand",
      kind: "admin"
    }
  ],
  inert: [
    "S3Client",
    "S3",
    "S3Client().send",
    "GetObjectCommand",
    "HeadObjectCommand",
    "ListObjectsV2Command"
  ]
};

/**
 * @aws-sdk/client-s3. A request is a command object sent with `client.send(new PutObjectCommand(input))`.
 * The command's class says what it does.
 */
export function awsSdkClientS3() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default awsSdkClientS3;

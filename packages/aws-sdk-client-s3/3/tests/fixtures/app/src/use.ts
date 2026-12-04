import * as lib from "@aws-sdk/client-s3";

export async function use(a: any, b: any, c: any) {
  new lib.PutObjectCommand(a, b, c);
  new lib.CopyObjectCommand(a, b, c);
  new lib.CreateBucketCommand(a, b, c);
  new lib.CreateMultipartUploadCommand(a, b, c);
  new lib.UploadPartCommand(a, b, c);
  new lib.CompleteMultipartUploadCommand(a, b, c);
  new lib.DeleteObjectCommand(a, b, c);
  new lib.DeleteObjectsCommand(a, b, c);
  new lib.DeleteBucketCommand(a, b, c);
  new lib.PutObjectAclCommand(a, b, c);
  new lib.PutBucketAclCommand(a, b, c);
  new lib.PutBucketPolicyCommand(a, b, c);
  new lib.DeleteBucketPolicyCommand(a, b, c);
  new lib.PutPublicAccessBlockCommand(a, b, c);
  new lib.DeletePublicAccessBlockCommand(a, b, c);
  new lib.PutBucketCorsCommand(a, b, c);
}

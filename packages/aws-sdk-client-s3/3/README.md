# @codemod-models/aws-sdk-client-s3-3

The S3 client: the commands that write, delete and change access to objects and buckets.

`awsSdkClientS3().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `PutObjectCommand`, `CopyObjectCommand`, `CreateBucketCommand`, the multipart upload commands (with `UploadPartCopyCommand`) are `fs-write`; `DeleteObjectCommand`, `DeleteObjectsCommand`, `DeleteBucketCommand` are `fs-delete`; the ACL, ownership, policy and public-access commands are `admin`. The action is where the command is made. The same methods of the aggregated `new S3()` client (`putObject`, `deleteObject`, ...) are listed too.
- Verified against @aws-sdk/client-s3 3.1185.0 (`dist-types/commands`, `dist-types/S3.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `@aws-sdk/client-s3`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1185.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

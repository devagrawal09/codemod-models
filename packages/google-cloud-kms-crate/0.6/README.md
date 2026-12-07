# @codemod-models/google-cloud-kms-crate-0.6

google-cloud-kms for Rust: key version template algorithms and asymmetric Cloud KMS calls.

```ts
import { googleCloudKmsCrate } from "@codemod-models/google-cloud-kms-crate-0.6";
const crates = googleCloudKmsCrate().security();
```

Verified against `google-cloud-kms` [0.6.0](https://static.crates.io/crates/google-cloud-kms/google-cloud-kms-0.6.0.crate) (`src/client.rs`, `src/grpc/apiv1/kms_client.rs`), plus `google-cloud-googleapis` [0.16.0](https://static.crates.io/crates/google-cloud-googleapis/google-cloud-googleapis-0.16.0.crate) (`src/google.cloud.kms.v1.rs`, also re-exported by this SDK). `create_crypto_key` takes a key version template with an enum or protobuf discriminant. Asymmetric signing and public-key retrieval name a remote key version; this API does not verify signatures or encrypt with its public keys, and only the re-exported raw gRPC stub exposes asymmetric decrypt. AES and MAC calls and symmetric key specs are excluded. The pinned proto does not expose ML-DSA or ML-KEM keys. The `-crate` suffix distinguishes this model from the JS `@google-cloud/kms` model.

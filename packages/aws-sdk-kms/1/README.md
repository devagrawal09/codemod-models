# @codemod-models/aws-sdk-kms-1

AWS SDK for Rust KMS requests: key specs, signatures, public-key retrieval, RSA encryption and ML-KEM.

```ts
import { awsSdkKms } from "@codemod-models/aws-sdk-kms-1";
const crates = awsSdkKms().security();
```

Verified against `aws-sdk-kms` [1.134.0](https://static.crates.io/crates/aws-sdk-kms/aws-sdk-kms-1.134.0.crate): `src/client/`, `src/operation/*/builders.rs`, and `src/types/_{key_spec,customer_master_key_spec,signing_algorithm_spec,encryption_algorithm_spec}.rs`. The typed setters on `create_key`, `sign`, `verify`, `encrypt`, and `decrypt` specify algorithms. `get_public_key` exposes the public portion only; the actual key is remote. ML-DSA and ML-KEM are post-quantum, not vulnerable algorithms. Explicit symmetric/HMAC and the symmetric defaults of completed requests are out of scope. Builder choices are read from the same fluent chain, not from a later reassignment or an independently constructed request.

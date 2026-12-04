# @codemod-models/aws-lc-rs-1

aws-lc-rs: ring-compatible signatures and key agreement on AWS-LC, plus ML-KEM. The algorithm constant at the call decides.

```ts
import { awsLcRs } from "@codemod-models/aws-lc-rs-1";
const crates = awsLcRs().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`aws_lc_rs`), its kind (`multi`), the algorithm constants a call names, and the module paths that are not public-key APIs (hash, MAC, AEAD, random). Written from the crate's documentation for 1.x.

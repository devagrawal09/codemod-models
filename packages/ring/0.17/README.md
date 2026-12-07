# @codemod-models/ring-0.17

ring: signatures, key agreement, hashes, MACs and AEADs. The algorithm constant at the call decides.

```ts
import { ring } from "@codemod-models/ring-0.17";
const crates = ring().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`ring`), its kind (`multi`), the algorithm constants a call names, and the module paths that are not public-key APIs (hash, MAC, AEAD, random). `deprecated_constant_time` (aliased as `constant_time`) and `deprecated_test` (aliased as `test`) are excluded under both names.

Verified against ring 0.17.14 (`src/lib.rs`, `src/signature.rs`, `src/agreement.rs`, `src/rsa.rs`). The record is `docs/security-models/verification/crates.json`.

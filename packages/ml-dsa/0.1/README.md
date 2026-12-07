# @codemod-models/ml-dsa-0.1

ml-dsa (RustCrypto): ML-DSA (FIPS 204), post-quantum signatures. The type parameter `MlDsa44` / `MlDsa65` / `MlDsa87` is the parameter set.

```ts
import { mlDsa } from "@codemod-models/ml-dsa-0.1";
const crates = mlDsa().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`ml_dsa`), its kind (`multi`), constants for the three parameter sets, the `signature` traits it re-exports (`ml_dsa::signature::{Signer, Verifier, ...}`), and the byte and encoding types that are not a public-key operation. Any other path of the crate is ML-DSA with the parameter set unnamed. Family `ML-DSA`, post-quantum; `key_bits` is null, as for every ML-DSA asset in these models, so records stay `needs_validation`. There is no default parameter set in code; the docs recommend `MlDsa65` (`src/lib.rs:16-18,222-227`).

The parameter set is read where the statement names it: `SigningKey::<MlDsa65>::generate()`, `SigningKey::<MlDsa87>::from_seed(..)`, `VerifyingKey::<MlDsa65>::decode(..)`. A `sign` / `verify` / `verifying_key` call on a key whose type is only in a parameter or `let` annotation (`key: &SigningKey<MlDsa65>`) is reached through that type but reported as ML-DSA without the set: the constants read the call's statement, not the receiver's declaration.

Versions: 0.1 (crates.io all-time 6.5M) generates with the `Generate` trait (`getrandom`, default); 0.0.x (1.1M) with `MlDsa65::key_gen(&mut rng)` returning a `KeyPair` (0.0.4 `src/lib.rs:771-801`), reported as operation `other` because `key_gen` is not a key-generation name for the Rust pass. Not reached: `sign_deterministic`, `sign_randomized`, `verify_with_context` (not in the pass's method table).

Verified against ml-dsa 0.1.2 (`src/lib.rs`, `src/param.rs`, `src/signing.rs`, `src/verifying.rs`, `Cargo.toml` features) and ml-dsa 0.0.4 (`src/lib.rs`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

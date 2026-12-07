# @codemod-models/p384-0.14

p384: NIST P-384 ECDSA and ECDH. The crate fixes the curve; the module (ecdsa or ecdh) fixes the use.

```ts
import { p384 } from "@codemod-models/p384-0.14";
const crates = p384().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`p384`), its kind (`curve`: P-384, ECDSA under `ecdsa`, ECDH under `ecdh`), the `signature` traits re-exported as `p384::ecdsa::signature::{Signer, Verifier}`, and the arithmetic types that are not a public-key operation by themselves. The same shape as the p256 model.

Features: `ecdsa` is on by default; `ecdh` is not. ECDSA signs with SHA-384 (`DigestAlgorithm for NistP384`, `src/ecdsa.rs:69-70`). `SecretKey` / `PublicKey` are either use, so the Rust pass leaves them `needs_validation` with the curve's size.

Older versions: 0.13 is the most downloaded line (crates.io all-time 0.13 115M, 0.14 17M). 0.13 code makes keys with `SigningKey::random(&mut OsRng)` / `EphemeralSecret::random(&mut OsRng)` (0.14: `generate()` through the `Generate` trait). The `random` names are in `crypto` with a note; they are not verified against 0.13 source. The `curve` kind covers any path of the crate, so 0.13 calls are reached too.

Verified against p384 0.14.0 (`src/lib.rs`, `src/ecdsa.rs`, `src/ecdh.rs`, `Cargo.toml` features). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

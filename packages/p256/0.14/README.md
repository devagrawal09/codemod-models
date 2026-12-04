# @codemod-models/p256-0.14

p256: NIST P-256 ECDSA and ECDH. The crate fixes the curve; the module (ecdsa or ecdh) fixes the use.

```ts
import { p256 } from "@codemod-models/p256-0.14";
const crates = p256().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`p256`), its kind (`curve`: P-256, ECDSA under `ecdsa`, ECDH under `ecdh`), the `signature` traits re-exported as `p256::ecdsa::signature::{Signer, Verifier}`, and the arithmetic types that are not a public-key operation by themselves.

Features: `ecdsa` is on by default; `ecdh` is not. ECDSA signs with SHA-256 (`DigestAlgorithm for NistP256`).

Older majors: 0.13 code makes keys with `SigningKey::random(&mut OsRng)` / `EphemeralSecret::random(&mut OsRng)` and encodes points as `EncodedPoint` (0.14: `generate()`, `Sec1Point`). The `random` names are in `crypto` with a note; they are not verified against 0.13 source. The `curve` kind covers any path of the crate, so 0.13 calls are reached too.

Verified against p256 0.14.0 (`src/lib.rs`, `src/ecdsa.rs`, `src/ecdh.rs`, `Cargo.toml` features, `CHANGELOG.md`). The record is `docs/security-models/verification/crates.json`.

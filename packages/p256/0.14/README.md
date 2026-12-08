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

**SEC1 public-key export.** OpenSK locks p256 0.14.0, ecdsa 0.17.0 and elliptic-curve 0.14.3. The published archives were matched to their Cargo.lock SHA-256 checksums. `p256/src/ecdsa.rs` aliases `VerifyingKey`; `ecdsa/src/verifying.rs` exposes `to_sec1_point(compress)` and `to_sec1_bytes()` (alloc). `elliptic-curve/src/public_key.rs` implements `ToSec1Point` and has an inherent `to_sec1_bytes()` for the generic `p256::PublicKey`. These calls export an existing public key in point/octet encoding; they do not sign, verify, generate or agree a key. Only the ECDSA wrapper fixes the key's role. Coordinate reads on the resulting point are not separate operations.

`VerifyingKey::from` exports the existing verifying key only when the operand resolves to an owned or borrowed `p256::ecdsa::SigningKey` (`ecdsa` 0.17.0, `src/signing.rs`). The other `From` overloads are not classified as that extraction.

`SigningKey::to_bytes` exports the existing secret scalar. `Signature::to_der` only encodes an existing signature. `EphemeralSecret::diffie_hellman` returns a `SharedSecret`; `raw_secret_bytes` exposes that existing secret, rather than performing another agreement.

# @codemod-models/k256-0.14

k256: secp256k1 ECDSA, ECDH and BIP-340 Schnorr. The crate fixes the curve; the module fixes the use.

```ts
import { k256 } from "@codemod-models/k256-0.14";
const crates = k256().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`k256`), the `signature` traits, and the arithmetic, hash and re-export paths that are not a public-key operation.

**Why `multi`, not `curve`.** The p256 / p384 models use the `curve` kind, which classifies any path holding `SigningKey`, `VerifyingKey` or `Signature` as ECDSA. k256 also has `schnorr::{SigningKey, VerifyingKey, Signature}` (BIP-340 Taproot Schnorr, default feature `schnorr`), which the `curve` kind would read as ECDSA. So this model is `multi` with four constants that read the call's path only (the patterns start with `^\S*`, which stops at the space before the statement text): `::schnorr` is Schnorr, `::ecdh` / `EphemeralSecret` / `diffie_hellman` is ECDH, `::ecdsa` / `SigningKey` / `VerifyingKey` / `Signature` / `RecoveryId` is ECDSA (SHA-256, `src/ecdsa.rs:117-118`), and anything else is `EC secp256k1`. Unlike the p256 model, `PublicKey` / `SecretKey` calls are then `EC` with the curve's size, so they read `confirmable` (the curve is fixed; the use is not), as openssl's `Nid` curve records do.

Schnorr is family `Schnorr`; like every other secp256k1 use it is quantum-vulnerable.

Features: `ecdsa`, `schnorr`, `pkcs8` on by default; `ecdh` is not. ECDSA public-key recovery (`VerifyingKey::recover_from_digest`, Ethereum's use) is reached as an ECDSA call; `sign_recoverable` is not (not in the pass's method table).

Older versions: 0.13 is the most downloaded line (crates.io all-time 0.13 87M, 0.14 4M). Its `SigningKey::random(&mut OsRng)` is in `crypto` with a note, not verified against 0.13 source; the constants read any path of the crate, so 0.13 calls are reached.

Verified against k256 0.14.0 (`src/lib.rs`, `src/ecdsa.rs`, `src/ecdh.rs`, `src/schnorr.rs`, `src/schnorr/signing.rs`, `Cargo.toml` features). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

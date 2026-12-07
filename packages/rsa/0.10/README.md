# @codemod-models/rsa-0.10

rsa (RustCrypto): RSA keys, PKCS#1 v1.5 / PSS signatures and PKCS#1 v1.5 / OAEP encryption. A literal bit size at key generation or the 0.10 `Generate` default (3072) names the modulus.

```ts
import { rsa } from "@codemod-models/rsa-0.10";
const crates = rsa().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`rsa`), its kind (`multi`: every path is RSA, the constants refine it), the `signature` traits re-exported as `rsa::signature::{Signer, Verifier, RandomizedSigner, ...}`, and the paths that are not a public-key operation (`sha2`, `rand_core`, big integers, `PublicKeyParts`).

The constants are tried in order on the call's path and its statement:

1. **Key size.** `RustCrate` has no key-size argument, so a size is read the way the openssl and rcgen models read one: a pattern for each common literal (1024, 2048, 3072, 4096) as the second argument of `RsaPrivateKey::new` / `PrivateKey::new` / `new_with_exp`, `pkcs1v15::SigningKey::random` and `pss::{SigningKey, BlindedSigningKey}::random`. A size held in a variable or a constant (`RsaPrivateKey::new(&mut rng, BITS)`) is not followed: the record is RSA with `key_bits` null.
2. **Library default.** 0.10 adds the `Generate` trait: `PrivateKey::generate()`, `pkcs1v15::SigningKey::generate()`, `pss::SigningKey::generate()` (and the `_from_rng` / `try_` forms) make a `PrivateKey::DEFAULT_BITS` = 3072-bit key with e = 65537 (`src/private_key.rs:148,618-639`). 0.9 has no default size.
3. **Padding scheme.** `Pkcs1v15Sign` and `pkcs1v15::{SigningKey, VerifyingKey, Signature}` are RSASSA-PKCS1-v1_5; `Pss` and `pss::*` are RSASSA-PSS; `Oaep` and `oaep::*` are RSAES-OAEP; `Pkcs1v15Encrypt` and `pkcs1v15::{EncryptingKey, DecryptingKey}` are RSAES-PKCS1-v1_5.
4. Anything else in the crate: RSA, the key decides the modulus.

Not reached by the Rust pass (listed in `crypto` with a note): `.encrypt(...)` / `.decrypt(...)` method calls and the 0.10 inherent methods (`oaep_encrypt`, `pkcs1v15_sign`, `pss_sign`, `pss_verify`, ...), because their names are not in the pass's method table; the padding value built in the same call (`Oaep::new::<Sha256>()`) is reached as its own record. `RsaPrivateKey::new` is reported as operation `other`: the pass names the operation from the last path segment, and `new` is not a key-generation name there.

Versions: 0.9 is by far the most downloaded line (crates.io, all versions: 0.9 251M, 0.10 15M). One package covers both: 0.10 keeps `RsaPrivateKey` / `RsaPublicKey` as deprecated aliases of `PrivateKey` / `PublicKey` (`src/lib.rs:294-300`) and `pss::BlindedSigningKey` deprecated; PKCS#1 v1.5 moved behind the opt-in `pkcs1v15` feature (CHANGELOG 0.10.0). 0.9 caps public keys at 4096 bits (`src/key.rs:174`); 0.10 accepts 1024 to 8192 and refuses to generate below 1024.

Post-quantum: RSA in every form here is quantum-vulnerable; the crate has no PQ algorithm.

Verified against rsa 0.10.0 (`src/lib.rs`, `src/private_key.rs`, `src/public_key.rs`, `src/pkcs1v15.rs`, `src/pkcs1v15/signing_key.rs`, `src/pss.rs`, `src/pss/signing_key.rs`, `src/oaep.rs`, `Cargo.toml` features, `CHANGELOG.md`) and rsa 0.9.10 (`src/lib.rs`, `src/key.rs`, `src/pkcs1v15.rs`, `src/pss.rs`, `src/pss/blinded_signing_key.rs`, `src/oaep.rs`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

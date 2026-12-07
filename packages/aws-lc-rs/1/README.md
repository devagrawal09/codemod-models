# @codemod-models/aws-lc-rs-1

aws-lc-rs: ring-compatible signatures and key agreement on AWS-LC, plus ML-KEM and ML-DSA (post-quantum). The algorithm constant at the call decides.

```ts
import { awsLcRs } from "@codemod-models/aws-lc-rs-1";
const crates = awsLcRs().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`aws_lc_rs`), its kind (`multi`), the algorithm constants a call names, and the module paths that are not public-key APIs (digest, HMAC, CMAC, AEAD, cipher, key wrap, random, KDFs, TLS PRF).

- **Post-quantum (PQ-safe)**: `kem::ML_KEM_512`, `ML_KEM_768`, `ML_KEM_1024` (family `ML-KEM`) and `signature::ML_DSA_44`, `ML_DSA_65`, `ML_DSA_87` with their `_SIGNING` forms (family `ML-DSA`), also through the deprecated `unstable::signature` aliases (`ML_DSA_*`, `MLDSA_*`, deprecated since 1.18.0). Their key size is not a bit count, so a record stays `needs_validation` with the parameter set named.
- **ECDSA**: every `ECDSA_<curve>_<hash>_{ASN1,FIXED}[_SIGNING]` constant: P-256, P-384, P-521 and secp256k1 with SHA-1, SHA-2 and SHA-3 hashes.
- **Ed25519**, **X25519**, **ECDH** P-256, P-384, P-521.
- **RSA**: key generation with `KeySize::Rsa2048`, `Rsa3072`, `Rsa4096`, `Rsa8192` (signing `rsa::KeyPair` and `PrivateDecryptingKey`); the `RSA_PKCS1_*` and `RSA_PSS_*` verification parameters and signing encodings (the key decides the modulus); OAEP (`OAEP_SHA*_MGF1SHA*`) and PKCS#1 v1.5 encryption.

Verified against aws-lc-rs 1.19.0 (`src/signature.rs:287-309, 750-1191`, `src/agreement.rs:150-172`, `src/kem.rs:76-102`, `src/rsa.rs:73-81`, `src/rsa/key.rs:43-55, 160-205`, `src/rsa/encryption.rs:66-100`, `src/rsa/encryption/oaep.rs:21-42`, `src/unstable/signature.rs`, `Cargo.toml` features). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

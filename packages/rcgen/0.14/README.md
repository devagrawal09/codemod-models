# @codemod-models/rcgen-0.14

rcgen: X.509 certificate, CSR and key generation. A signature algorithm constant decides; without one the key is ECDSA P-256 (P-384 from 0.14.11).

```ts
import { rcgen } from "@codemod-models/rcgen-0.14";
const crates = rcgen().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`rcgen`), its kind (`multi`), the `PKCS_*` signature algorithm constants as an algorithm table, and the default when none is given: `KeyPair::generate()` and `generate_simple_self_signed` make an ECDSA P-256 (`PKCS_ECDSA_P256_SHA256`) key.

The default changed in 0.14.11 (published 2026-12-04): from that release `KeyPair::generate()` makes ECDSA P-384 (`PKCS_ECDSA_P384_SHA384`). 0.13.0 to 0.14.10 make P-256 (`key_pair.rs`), and 0.12 generated the key from `CertificateParams::default().alg`, also P-256. Rust models are chosen by crate name only, so the model records P-256, the default of every release before 0.14.11 (over 99% of rcgen downloads on crates.io when this was written); a repository whose `Cargo.lock` pins 0.14.11 or later has P-384 keys there instead.

Backends: `ring` is the default feature. P-521, ML-DSA and RSA key generation need `aws_lc_rs`; with `ring`, `KeyPair::generate_for(&PKCS_RSA_SHA256)` returns `KeyGenerationUnavailable`.

Older majors: 0.12 and older issued certificates with `Certificate::from_params(params)` and signed at serialization (`serialize_der`, `serialize_pem`, `serialize_*_with_signer`). Those names are in `crypto` with a note from `docs/0.12-to-0.13.md`; the 0.12 default algorithm (`CertificateParams::default().alg`, P-256) was checked against 0.12.1 source.

The default key was checked in rcgen 0.12.1, 0.13.0, 0.13.2, 0.14.0, 0.14.3, 0.14.5 to 0.14.10 and 0.14.11 (`src/key_pair.rs`, `src/lib.rs`). Verified against rcgen 0.14.11 (`src/lib.rs`, `src/key_pair.rs`, `src/sign_algo.rs`, `src/certificate.rs`, `Cargo.toml` features, `docs/0.12-to-0.13.md`). The record is `docs/security-models/verification/crates.json`.

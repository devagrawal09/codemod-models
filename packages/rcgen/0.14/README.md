# @codemod-models/rcgen-0.14

rcgen: X.509 certificate, CSR and key generation. A signature algorithm constant decides; without one the key is ECDSA P-384.

```ts
import { rcgen } from "@codemod-models/rcgen-0.14";
const crates = rcgen().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`rcgen`), its kind (`multi`), the `PKCS_*` signature algorithm constants as an algorithm table, and the default when none is given: `KeyPair::generate()` and `generate_simple_self_signed` make an ECDSA P-384 (`PKCS_ECDSA_P384_SHA384`) key.

Backends: `ring` is the default feature. P-521, ML-DSA and RSA key generation need `aws_lc_rs`; with `ring`, `KeyPair::generate_for(&PKCS_RSA_SHA256)` returns `KeyGenerationUnavailable`.

Older majors: 0.12 and older issued certificates with `Certificate::from_params(params)` and signed at serialization (`serialize_der`, `serialize_pem`, `serialize_*_with_signer`). Those names are in `crypto` with a note from `docs/0.12-to-0.13.md`; they are not verified against 0.12 source, nor is the 0.12 default algorithm.

Verified against rcgen 0.14.11 (`src/lib.rs`, `src/key_pair.rs`, `src/sign_algo.rs`, `src/certificate.rs`, `Cargo.toml` features, `docs/0.12-to-0.13.md`). The record is `docs/security-models/verification/crates.json`.

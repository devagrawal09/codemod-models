# @codemod-models/jsonwebtoken-crate-12

jsonwebtoken (Rust crate): JWT encode and decode. The Algorithm in the Header or Validation decides; HS* are symmetric.

```ts
import { jsonwebtokenCrate } from "@codemod-models/jsonwebtoken-crate-12";
const crates = jsonwebtokenCrate().security();
```

Package directory `packages/jsonwebtoken-crate` because the npm library of the same name owns `packages/jsonwebtoken`; the facts' library name is `jsonwebtoken`, ecosystem `crates`.

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`jsonwebtoken`), its kind (`jwt`), the `Algorithm` variants as constants (RS*, PS*, ES256, ES384, EdDSA = Ed25519; HS* are HMAC, symmetric), the key constructors (`from_rsa_pem`, `from_ec_pem`, `from_ed_pem`, `from_secret`, ...) and the HS256 default of `Header::default()` / `Validation::default()`.

`crypto` lists `encode(&header, &claims, &key)` (the header's alg), `decode(token, &key, &validation)` (the validation's `algorithms` allow-list), `Header::new`, `Validation::new`, the key constructors and the `dangerous` helpers. `switches` lists the calls that skip verification: `dangerous::insecure_decode` and `insecure_decode_claims` in 12; `Validation::insecure_disable_signature_validation()` (8.x to 10.x, removed in 11.0.0) and 7.x's `dangerous_insecure_decode` from the changelog.

Since 10.0.0 the crate needs a crypto backend: the `aws_lc_rs` or `rust_crypto` feature, or `CryptoProvider::install_default`. 9.x used ring internally; the encode/decode/Header/Validation/key-constructor names modeled here are the same in 9.x (from CHANGELOG.md, not verified against 9.x source).

Not expressible: assignments to `Validation` fields (`validation.validate_exp = false`, `validation.algorithms = ...`) are not calls, so no switch can name them.

Verified against jsonwebtoken 12.0.0 (`src/lib.rs`, `src/algorithms.rs`, `src/encoding.rs`, `src/decoding.rs`, `src/validation.rs`, `src/header.rs`, `src/crypto`, `Cargo.toml` features, `CHANGELOG.md`). The record is `docs/security-models/verification/crates.json`.

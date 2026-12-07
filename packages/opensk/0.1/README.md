# OpenSK 0.1

`opensk().security()` supplies Rust inventory facts for OpenSK's public credential and COSE key APIs.

Verified against the `opensk` path crate at [Google OpenSK `94b464f`](https://github.com/google/OpenSK/tree/94b464f12d27429b7b788f222b99c14474e825ea/libraries/opensk): `src/api/private_key.rs` (`PrivateKey`), `src/ctap/data_formats.rs` (`CoseKey`). The firmware locks this path crate at 0.1.0.

- `PrivateKey` encodes, signs with, imports and exports a provider key. Only `new_ecdsa` fixes ES256 at the API boundary; other operations depend on the variant, argument or encoded tag. Ed25519 is feature-gated.
- `CoseKey` encodes public keys and checks their structure on decode. `try_into_ecdh_public_key` is the separate P-256 provider-key import. Generic COSE decode does not assert one family or curve.
- This model does not infer a concrete provider from trait declarations or treat storage, transport or arbitrary CBOR helpers as cryptographic operations. The inventory can apply these facts to in-crate references when Rust resolves them to the actual workspace declarations.

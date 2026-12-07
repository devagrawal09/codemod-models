# @codemod-models/rustls-0.23

The re-exported `pki_types::CertificateDer` PEM iterators decode certificate
blocks without validating the DER or authenticating a peer. The AWS-LC
`sign::any_supported_type` loader imports a signing key; it does not sign or
determine the key algorithm from the API alone.

rustls: TLS. Which builder calls set what a connection accepts; the key exchange and certificate algorithms are negotiated.

```ts
import { rustls } from "@codemod-models/rustls-0.23";
const crates = rustls().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`rustls`), its kind (`tls`), the builder methods that set what a TLS connection accepts (`with_root_certificates`, `with_webpki_verifier`, `dangerous().with_custom_certificate_verifier`, `with_protocol_versions`, `with_ech`, the verifier builders' `allow_unauthenticated`, `allow_unknown_revocation_status`, `with_crls`, and `CryptoProvider::install_default`), and the key-exchange group constants (`kx_group::X25519MLKEM768`, `SECP256R1MLKEM768`, `MLKEM768`, `MLKEM1024`, `SECP384R1`, `SECP256R1`, `X25519`) when a statement builds a provider from them.

The `rustls::pki_types::CertificateDer` PEM readers and iterators decode typed CERTIFICATE sections into DER. Iterators decode on consumption. This is a certificate format boundary, not certificate validation or an algorithm selection.

The default crypto provider at 0.23: the default features include `aws_lc_rs` (and the now-obsolete `prefer-post-quantum`). With aws-lc-rs the default key-exchange groups are X25519MLKEM768 (hybrid post-quantum), SECP384R1, X25519, SECP256R1, in that order (`crypto/aws_lc_rs/mod.rs:254-259`); `MLKEM768` alone is not offered by default. With only the `ring` feature the groups are SECP384R1, X25519, SECP256R1 (`crypto/ring/mod.rs:178-182`), and `crypto::ring::default_provider` is deprecated since 0.23.48 ("no support for post-quantum algorithms"). With both or neither feature, or with `custom-provider`, the code must install a provider itself (`crypto/mod.rs:267-289`).

Verified against rustls 0.23.48 (`src/lib.rs`, `src/builder.rs`, `src/client/builder.rs`, `src/server/builder.rs`, `src/client/client_conn.rs`, `src/webpki/*.rs`, `src/crypto/mod.rs`, `src/crypto/aws_lc_rs/mod.rs`, `src/crypto/ring/mod.rs`, `src/manual/defaults.rs`, `Cargo.toml` features). The record is `docs/security-models/verification/crates.json`.

**Certificate resolvers.** Also checked Warpgate's locked rustls 0.23.46 (published archive matched the Cargo.lock SHA-256). `src/server/builder.rs` sets a `ResolvesServerCert` through `with_cert_resolver`, also called by the single-certificate builders. `src/client/builder.rs` sets a `ResolvesClientCert` through `with_client_cert_resolver`, also called by `with_client_auth_cert` and `with_no_client_auth`. These are already modeled as TLS configuration, not a fixed certificate signature algorithm or group. In multiline chains the Rust pass reports the call expression's starting line (the builder), not the line of the final `.with_cert_resolver` suffix.

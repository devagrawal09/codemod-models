# @codemod-models/rustls-webpki-0.103

rustls-webpki (`webpki` in paths): X.509 certificate path validation. A `SignatureVerificationAlgorithm` constant next to the call names the algorithm; otherwise the certificates carry it.

```ts
import { rustlsWebpki } from "@codemod-models/rustls-webpki-0.103";
const crates = rustlsWebpki().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`webpki`), its kind (`pki`), and the `SignatureVerificationAlgorithm` constants a call names (`webpki::ring::*`, `webpki::aws_lc_rs::*`).

[`EndEntityCert::verify_signature`](https://docs.rs/rustls-webpki/0.103.17/webpki/struct.EndEntityCert.html#method.verify_signature) verifies a message signature with the certificate's public key, not the certificate's chain or subject name. Both associated-call and receiver syntax are modeled. An opaque algorithm argument stays unknown.

Verified against rustls-webpki 0.103.17 (`Cargo.toml` `[lib]` name `webpki`, `src/lib.rs`, `src/ring_algs.rs`, `src/aws_lc_rs_algs.rs`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

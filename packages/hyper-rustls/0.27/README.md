# @codemod-models/hyper-rustls-0.27

hyper-rustls: HTTPS connectors over rustls. Negotiated algorithms; the builder chooses trust roots.

```ts
import { hyperRustls } from "@codemod-models/hyper-rustls-0.27";
const crates = hyperRustls().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`hyper_rustls`), its kind (`tls`), the builder methods that set what a TLS connection accepts: `HttpsConnectorBuilder` (`with_tls_config`, `with_native_roots`, `with_webpki_roots`, `with_platform_verifier`, `try_with_platform_verifier`, the `with_provider_and_*` forms, and `https_or_http`, which also allows plain HTTP) and the `ConfigBuilderExt` trait on a rustls config builder (`with_native_roots`, `with_webpki_roots`, `with_platform_verifier`).

Feature gates: `with_native_roots` needs `rustls-native-certs` (default via `native-tokio`), `with_webpki_roots` needs `webpki-roots` (`webpki-tokio`), `with_platform_verifier` needs `rustls-platform-verifier`. Default features include `aws-lc-rs` (rustls' aws-lc-rs provider, X25519MLKEM768 first). The crate does not re-export rustls.

Verified against hyper-rustls 0.27.10 (`src/lib.rs`, `src/config.rs`, `src/connector/builder.rs`, `Cargo.toml` features). The record is `docs/security-models/verification/crates.json`.

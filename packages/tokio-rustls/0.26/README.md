# @codemod-models/tokio-rustls-0.26

tokio-rustls: async TLS streams over rustls. Negotiated algorithms.

```ts
import { tokioRustls } from "@codemod-models/tokio-rustls-0.26";
const crates = tokioRustls().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`tokio_rustls`), its kind (`tls`). The crate re-exports rustls (`pub use rustls`, `src/lib.rs:49`), so code that writes `tokio_rustls::rustls::ClientConfig::builder().with_root_certificates(..)` without importing `rustls` itself is configuring rustls: the model carries rustls 0.23's builder methods and key-exchange group constants for that case. `TlsConnector::from(Arc<ClientConfig>)` and `TlsAcceptor::from(Arc<ServerConfig>)` wrap a rustls config.

Default features: `aws_lc_rs`, `logging`, `tls12` (so rustls' aws-lc-rs provider, X25519MLKEM768 first); `ring` and `fips` forward to rustls.

Verified against tokio-rustls 0.26.6 (`src/lib.rs`, `src/client.rs`, `src/server.rs`, `Cargo.toml` features). The record is `docs/security-models/verification/crates.json`.

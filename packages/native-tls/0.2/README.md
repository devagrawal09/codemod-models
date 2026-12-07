# @codemod-models/native-tls-0.2

native-tls: platform TLS (OpenSSL, SChannel, Secure Transport). The platform library negotiates the algorithms; native-tls only sets versions, roots and verification switches.

```ts
import { nativeTls } from "@codemod-models/native-tls-0.2";
const crates = nativeTls().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`native_tls`), its kind (`tls`), and the builder methods that set what a connection accepts (`danger_accept_invalid_certs`, `danger_accept_invalid_hostnames`, `min_protocol_version`, `max_protocol_version`, `disable_built_in_roots`, `add_root_certificate`, `use_sni`), reached by name in a file that imports the crate. `switches` lists the unsafe values: `danger_accept_invalid_certs(true)`, `danger_accept_invalid_hostnames(true)`, and a minimum version of `None`, SSL 3, TLS 1.0 or TLS 1.1.

**Defaults.** `TlsConnector::new()` = `TlsConnector::builder().build()`: minimum TLS 1.2, no maximum, built-in roots, SNI, certificate and host-name verification on (`src/lib.rs:481-505`); `TlsAcceptor` likewise has minimum TLS 1.2 (`src/lib.rs:629-633`). native-tls has no setting for cipher suites, key-exchange groups or signature algorithms: those are the platform library's own defaults (on OpenSSL the client is the openssl crate's `SslConnector::builder` defaults and the server `SslAcceptor::mozilla_intermediate`, `src/imp/openssl.rs:287,391`; no group list is set) (OpenSSL on Linux and other Unix, SChannel on Windows, Secure Transport on macOS / iOS, which has no TLS 1.3). Whether a connection uses a post-quantum hybrid group depends on that library and its version (for example, OpenSSL 3.5 offers X25519MLKEM768 by default), not on this code, so every record is a negotiated TLS record and the platform is the thing to check.

Versions: 0.2 is the only line in use (crates.io all-time 0.2 408M, 0.1 1.7M).

Verified against native-tls 0.2.18 (`src/lib.rs`, `src/imp/*.rs` (no group or cipher setting), `Cargo.toml` features). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

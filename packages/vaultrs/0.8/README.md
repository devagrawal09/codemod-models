# @codemod-models/vaultrs-0.8

vaultrs: Vault client. Covers reqwest TLS settings and remote Transit, PKI and SSH CA operations. Vault decides the issuer key and signature algorithm, not this client.

```ts
import { vaultrs } from "@codemod-models/vaultrs-0.8";
const facts = vaultrs().security();
```

## Verification

Verified against [vaultrs 0.8.0 from crates.io](https://static.crates.io/crates/vaultrs/vaultrs-0.8.0.crate), SHA-256 `30ffcc0e81025065dda612ec1e26a3d81bb16ef3062354873d17a35965d68522` (matches Cargo.lock).

| Source | Behavior |
| --- | --- |
| `Cargo.toml`, `src/client.rs:83–136,179–202,243–340` | `VaultClient::new` passes the builder settings to reqwest. Default feature `rustls`; `rustls-no-provider` also selects rustls. No vaultrs TLS version or cipher override. If `verify` is omitted, an unset `VAULT_SKIP_VERIFY` means verification on; `0`, `f` and `false` also mean verification on (case-insensitive), other readable values disable it. An explicit `verify` overrides that environment fallback. Address comes from `VAULT_ADDR`, then defaults to plain `http://127.0.0.1:8200`. Extra CAs and client identity are separate from verification. |
| `src/transit.rs`, `src/api/transit.rs`, `src/api/transit/requests.rs` | Key creation and encrypt-on-create can send an optional `KeyType`; the public-key variants are Ed25519, ECDSA P-256/P-384/P-521 and RSA 2048/3072/4096. Unlike optional create/encrypt parameters, `ImportKeyRequest.key_type` is non-optional and its builder uses the symmetric AES-256-GCM default if not set. Sign, verify, encrypt, decrypt and rewrap use named server keys. The sign/verify builders can request RSA-PSS or PKCS#1 v1.5, and can supply a digest; the SDK does not fill those options. Transit verify can also verify HMAC. Hash, HMAC, random bytes and symmetric data-key generation are not public-key APIs. |
| `src/pki.rs`, `src/api/pki/requests.rs` | Issuance, intermediate CSR/CA generation, CSR generation for cross-signing, and imports are Vault requests. Builder options and PEM data are forwarded; the SDK does not pick the issuer's signing algorithm. PKI issuance settings and key availability are decided at the server; PKI role configuration can constrain requested key type and size. |
| `src/ssh.rs:48–115`, `src/api/ssh/requests.rs:239–331` | `ssh::ca::{generate,set,read,sign}` delegate SSH CA operations to Vault. `generate` sets `generate_signing_key=true`; its request does not expose `key_type`. `sign` sends the public key and role/optional certificate fields; its request has no signer algorithm field. `ssh::role::set` can set server role policy, including `algorithm_signer`; SSH `generate` and `verify_otp` are OTP endpoints, not CA operations. |

The transport behavior was checked against [reqwest 0.13.5](https://static.crates.io/crates/reqwest/reqwest-0.13.5.crate), SHA-256 `16a1cfa75cc186dd73d5818e510e042e40927bccc9c236b061cea97e1eb08029` (matches Cargo.lock): `src/async_impl/client.rs::tls_danger_accept_invalid_certs` flips certificate verification; the client build path applies it to the selected backend.

The Rust scan needs a resolved builder receiver for the TLS facts. A constructor-only inference can report the method as generic `verify` instead. The switch table records the explicit unsafe value; it does not evaluate environment variables or application config.

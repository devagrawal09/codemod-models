# @codemod-models/wasefire-0.8

wasefire: applet crypto facade (ECDSA P-256/P-384, ECDH, Ed25519) plus the applet-api and board-api crates it calls. No curve default.

```ts
import { wasefire } from "@codemod-models/wasefire-0.8";
const crates = wasefire().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`). `security()` returns three crates: `wasefire` (0.8.1), `wasefire_applet_api` (0.9.0, the version 0.8.1 depends on) and `wasefire_board_api` (0.10.0). wasefire does not `pub use` the other two. It calls them.

**Why `multi`.** One crate, several algorithms. The module names the family (`ecdsa`, `ecdh`, `ed25519`, `ec`, `ecc`). The curve is a type parameter (`Private<P256>`, `Private<P384>`) or a `Curve::P256` / `Curve::P384` variant, not a library default. A call is confirmable only when that name is in the call's path or statement. `Private::generate()` with `P256` only on a wrapper type (OpenSK's shape) is ECDSA with the curve absent.

**Defaults** (`absent` = the caller must name it; `default` = a no-argument call of that API is this algorithm):

| API | default |
| --- | --- |
| `ecdsa` / `ecdh` / `ec` curve | absent (P-256 or P-384) |
| `ed25519` | Ed25519 |
| `hash::Digest::new` / `Hmac::new` / `hkdf` | absent (`Algorithm::Sha256` or `Sha384`) |
| `hash::sha256` / `hmac_sha256` | SHA-256 / HMAC-SHA-256 (those functions only) |
| `cbc` | AES-256-CBC |
| `ccm` | AES-128-CCM (Bluetooth: 16-byte key, 8-byte nonce, 4-byte tag) |
| `gcm` tag length | absent (`tag_length()`); the cipher is AES-256-GCM |

Hash, HMAC, HKDF, CBC, CCM and GCM are symmetric. They are `notPublicKey`, so the Rust pass does not emit them as public-key uses. Every public-key algorithm here is quantum-vulnerable. The crate has no ML-KEM, ML-DSA or hybrid.

wasefire's default feature is `full-api`, which turns every crypto module on. That does not pick an algorithm. board-api has no default features; its crypto modules are off until a feature enables them.

`Shared::new` and applet-api `shared` are key agreement. The Ed25519 facade's `Private::public` and both key types' `export` are modeled on the exact receivers. `generate`, `import`, and `public` return typed keys on success, not on the unwrapped `Result` itself.

Verified against wasefire 0.8.1, wasefire-applet-api 0.9.0 and wasefire-board-api 0.10.0 (crate sources and docs.rs). Older releases were not read. The record is `docs/security-models/verification/crypto-tier2-crates.json`.

The ECDH facade also models `Private::public` and `Public::export`. Verified in
[`ecdh.rs` at `1e46740`](https://github.com/google/wasefire/blob/1e46740ed6fe9b9900606454928bd3ae8c11cc7e/crates/prelude/src/crypto/ecdh.rs)
(`wasefire 0.9.0-git`, the OpenSK firmware's gitlink), as well as the 0.8.1 API.
`Shared::export` writes an already-derived shared secret; it is not a second key agreement.

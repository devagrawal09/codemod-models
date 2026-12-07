# @codemod-models/webauthn-rs-0.6

webauthn-rs: a WebAuthn / passkey relying party. Each credential's key decides the signature algorithm, out of the default allow-list ES256, ES384, RS256 (0.5: ES256, RS256).

```ts
import { webauthnRs } from "@codemod-models/webauthn-rs-0.6";
const crates = webauthnRs().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`webauthn_rs`), its kind (`multi`), the `COSEAlgorithm` constants, the library default as a constant on `WebauthnBuilder::new`, and the re-exports that are not a public-key operation (`Url`, `Uuid`, errors).

**What decides the algorithm.** The relying party does not sign. It sends an allow-list of COSE algorithms with each registration challenge; the user's authenticator makes a key pair of one of them, and later assertions are verified with that credential key. `WebauthnBuilder::new` sets the list to `COSEAlgorithm::secure_algs()` (`src/lib.rs:305`) and the builder has no setter for it, so in webauthn-rs the list is always the default:

| version | `secure_algs()` | source |
| --- | --- | --- |
| 0.6.2 | ES256, ES384, RS256 | webauthn-rs-proto 0.6.2 `src/cose.rs:45-56` |
| 0.5.5 | ES256, RS256 | webauthn-rs-proto 0.5.5 `src/cose.rs:45-56` |

EdDSA is commented out of the list ("testing required"). Assertion verification handles ECDSA P-256, ECDSA P-384 and RSA PKCS#1 v1.5 SHA-256 keys; a P-521 key verifies as false (webauthn-rs-core 0.6.2 `src/crypto.rs:526-567`). The `WebauthnBuilder::new` record is family `unknown` with the default list as its algorithm text and the note above: the code cannot show which of the allowed algorithms a user's key has.

**Reach of the Rust pass.** The documented import is `use webauthn_rs::prelude::*;`. The pass binds a glob against this model's `exports`, so `WebauthnBuilder::new` is reached from the prelude (fixture `prelude.rs`) as well as from a named import. The `Webauthn` methods (`start_passkey_registration`, `finish_passkey_registration`, `start_passkey_authentication`, `finish_passkey_authentication`, `start_discoverable_authentication`, `finish_discoverable_authentication`, and the security-key, attested, google-password-manager and resident-key variants) are not in the pass's method table; they are in `crypto` with a note.

Not modeled: `webauthn-rs-core` (the lower-level `WebauthnCore`, whose challenge builder does take `credential_algorithms`, `src/core.rs:120`), and the attestation CA lists. Post-quantum: none of the COSE algorithms webauthn-rs accepts is PQ; the crate has no ML-DSA option.

Versions: 0.5 is the most downloaded line (crates.io all-time: 0.5 7.4M, 0.3 1.9M, 0.6 0.9M); the public function names checked here are the same in 0.5.5 and 0.6.2, only the default list differs.

Verified against webauthn-rs 0.6.2 (`src/lib.rs`, `Cargo.toml` features), webauthn-rs-core 0.6.2 (`src/core.rs`, `src/crypto.rs`), webauthn-rs-proto 0.6.2 (`src/cose.rs`), and webauthn-rs 0.5.5 / webauthn-rs-proto 0.5.5 for the 0.5 default. The record is `docs/security-models/verification/crypto-tier2-crates.json`.

# @codemod-models/ed25519-dalek-3

ed25519-dalek: Ed25519 signing and verifying keys. The crate fixes the algorithm.

```ts
import { ed25519Dalek } from "@codemod-models/ed25519-dalek-3";
const crates = ed25519Dalek().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`ed25519_dalek`), its kind (`fixed`: Ed25519), the traits it re-exports (`Signer`, `Verifier`, and with `digest` `DigestSigner`, `DigestVerifier`), and the re-exports that are not public-key APIs (`Sha512`, `Digest`, `rand_core`).

`crypto` lists the calls: `SigningKey::generate` (`rand_core` feature), `SigningKey::from_bytes`, `sign`, `verifying_key`, `VerifyingKey::from_bytes`, `verify`, `verify_strict`, the prehashed (Ed25519ph) forms and `verify_batch` (`batch` feature).

Older majors: 1.x code names the keys `Keypair` and `PublicKey` (renamed in 2.0.0) and uses `ExpandedSecretKey` without the `hazmat` feature. Those names are in `crypto` with a note; they come from the changelog, not from 1.x source. The `fixed` kind covers any path of the crate, so 1.x calls are reached too.

Verified against ed25519-dalek 3.0.0 (`src/lib.rs` re-exports, `src/signing.rs`, `src/verifying.rs`, `Cargo.toml` features, `CHANGELOG.md`). The record is `docs/security-models/verification/crates.json`.

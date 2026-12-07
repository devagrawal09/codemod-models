# @codemod-models/x25519-dalek-3

x25519-dalek: X25519 key agreement (RFC 7748). Every call is X25519.

```ts
import { x25519Dalek } from "@codemod-models/x25519-dalek-3";
const crates = x25519Dalek().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`x25519_dalek`), its kind (`fixed`: X25519, 256-bit), and the re-exported `rand_core` as not a public-key operation. Every call of the crate is X25519, so each record is `confirmable`; X25519 is quantum-vulnerable.

API: `EphemeralSecret` (one use, consumed by `diffie_hellman`), `ReusableSecret` (`reusable_secrets` feature), `StaticSecret` (`static_secrets` feature, also `From<[u8; 32]>`), `PublicKey::from(&secret)` / `PublicKey::from([u8; 32])`, and the raw `x25519(k, u)`. Keys come from `random_from_rng(&mut rng)` or `random()` (`getrandom` feature). The pass reports `PublicKey::from` / `StaticSecret::from` as operation `other` (it names operations from the last path segment; `from` is not `from_*`).

Versions: 2.x is the most downloaded line (crates.io all-time 2 87M, 3 13M). 3.0.0 removed the deprecated `EphemeralSecret::new(rng)` / `ReusableSecret::new` / `StaticSecret::new` (CHANGELOG 3.0.0); the `fixed` kind reaches them anyway (fixture line 19). The other names are the same.

Verified against x25519-dalek 3.0.0 (`src/lib.rs`, `src/x25519.rs`, `Cargo.toml` features, `CHANGELOG.md`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

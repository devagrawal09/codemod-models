# @codemod-models/curve25519-dalek-4

curve25519-dalek: Curve25519 group arithmetic (Edwards, Montgomery and Ristretto points). Montgomery points are X25519; the protocol built on the other forms decides.

```ts
import { curve25519Dalek } from "@codemod-models/curve25519-dalek-4";
const crates = curve25519Dalek().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`curve25519_dalek`), its kind (`multi`), and one constant rule: a call through the `montgomery` module, `MontgomeryPoint` or `constants::X25519_BASEPOINT` is X25519 (256 bits). Edwards and Ristretto points (`EdwardsPoint::mul_base_clamped`, `RistrettoPoint`, `Scalar`) are group arithmetic a protocol builds on (Ed25519, OPAQUE, Ristretto-based schemes), so a call there stays `needs_validation` with the algorithm unknown.

The facts are the same in 4.x and 5.x (the modules and names did not change): verified against curve25519-dalek 4.1.3 and 5.1.0 (`src/lib.rs:64-100`, `src/montgomery.rs` (`MontgomeryPoint`, `mul_clamped`, `mul_base_clamped`), `src/edwards.rs` (`mul_clamped`, `mul_base_clamped`, `to_montgomery`), `src/constants.rs:51`, `CHANGELOG.md`). The package keeps its round-one name (`-4`) and covers 5.x too. The record is `docs/security-models/verification/crypto-tier2-crates.json`.

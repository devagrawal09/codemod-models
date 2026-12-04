# @codemod-models/curve25519-dalek-4

curve25519-dalek: Curve25519 group arithmetic (Edwards, Montgomery and Ristretto points). Montgomery points are X25519; the protocol built on the other forms decides.

```ts
import { curve25519Dalek } from "@codemod-models/curve25519-dalek-4";
const crates = curve25519Dalek().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`curve25519_dalek`), its kind (`multi`), the algorithm constants a call names. Written from the crate's documentation for 4.x.

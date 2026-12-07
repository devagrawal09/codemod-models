# `@codemod-models/ed25519-compact-1`

Rust security facts for the standard Ed25519 signing and verifying APIs in
[`ed25519-compact` 1.x](https://docs.rs/crate/ed25519-compact/1.0.11/source/src/ed25519.rs).
The crate fixes the algorithm and key size. The 64-byte serialized secret key
contains both a seed and the public key; it does not describe a 512-bit key.

```ts
import { ed25519Compact } from "@codemod-models/ed25519-compact-1";

const facts = ed25519Compact().security();
```

The facts cover `KeyPair` generation and raw key import, `SecretKey::public_key`,
`SecretKey::sign`, and `PublicKey::verify`. Simply loading a seed, noise, or a
serialized signature is not a key operation. This model does not cover blind keys
or X25519. The scanner does not evaluate Cargo feature activation.

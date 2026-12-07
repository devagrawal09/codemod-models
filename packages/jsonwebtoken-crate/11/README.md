# @codemod-models/jsonwebtoken-crate-11

```ts
import { jsonwebtokenCrate } from "@codemod-models/jsonwebtoken-crate-11";
const crates = jsonwebtokenCrate().security();
```

Rust `jsonwebtoken` JWT facts verified against the [11.1.0 crate source](https://static.crates.io/crates/jsonwebtoken/jsonwebtoken-11.1.0.crate). The Rust version selector uses `^11.1.0` (11.1 or later in major 11).

- `decode_header` parses only the header, with no signature or claim validation (`src/decoding.rs:322–337`).
- `DecodingKey::from_jwk` imports key material based on the JWK, including symmetric keys; it does not prove a particular algorithm (`src/decoding.rs:212–230`).
- `decode` checks the header algorithm against `Validation.algorithms`, verifies the signature, and validates the claims (`src/decoding.rs:270–288,339–364`). The model does not determine how application wrappers select or pass in a JWK or validation policy.
- The signing, key-constructor, and algorithm facts come from `src/algorithms.rs`, `src/encoding.rs`, `src/decoding.rs`, `src/validation.rs` and `src/crypto`. The unverified decoders are `dangerous` exports, not verification APIs (`src/lib.rs:15–18`).

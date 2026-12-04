# @codemod-models/spki-0.7

spki: X.509 SubjectPublicKeyInfo. The algorithm identifier is data carried by the key.

```ts
import { spki } from "@codemod-models/spki-0.7";
const crates = spki().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`spki`), its kind (`pki`). Written from the crate's documentation for 0.7.x.

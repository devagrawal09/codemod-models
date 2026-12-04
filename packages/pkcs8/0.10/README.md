# @codemod-models/pkcs8-0.10

pkcs8: PKCS#8 private key encoding. The key's algorithm is data carried by the key.

```ts
import { pkcs8 } from "@codemod-models/pkcs8-0.10";
const crates = pkcs8().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`pkcs8`), its kind (`pki`). Written from the crate's documentation for 0.10.x.

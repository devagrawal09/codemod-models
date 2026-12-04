# @codemod-models/rustls-0.23

rustls: TLS. Which builder calls set what a connection accepts; the key exchange and certificate algorithms are negotiated.

```ts
import { rustls } from "@codemod-models/rustls-0.23";
const crates = rustls().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`rustls`), its kind (`tls`), the builder methods that set what a TLS connection accepts. Written from the crate's documentation for 0.23.x.

# @codemod-models/hyper-rustls-0.27

hyper-rustls: HTTPS connectors over rustls. Negotiated algorithms; the builder chooses trust roots.

```ts
import { hyperRustls } from "@codemod-models/hyper-rustls-0.27";
const crates = hyperRustls().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`hyper_rustls`), its kind (`tls`), the builder methods that set what a TLS connection accepts. Written from the crate's documentation for 0.27.x.

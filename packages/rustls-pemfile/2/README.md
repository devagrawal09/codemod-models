# @codemod-models/rustls-pemfile-2

rustls-pemfile: parses PEM files into DER certificates and keys. No cryptographic operation.

```ts
import { rustlsPemfile } from "@codemod-models/rustls-pemfile-2";
const crates = rustlsPemfile().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`rustls_pemfile`), so an import is known and not listed as unmodeled, and `notPublicKey: "."`: no call of the crate is a public-key operation. `none` says why.

`certs`, `private_key`, `csr`, `crls`, `rsa_private_keys`, `pkcs8_private_keys`, `ec_private_keys`, `public_keys`, `read_one`, `read_all` and `read_one_from_slice` decode PEM sections into `rustls-pki-types` DER values. Encrypted keys are not supported. 2.2.0 is a thin layer over `rustls-pki-types`' PEM API.

Verified against rustls-pemfile 2.2.0 (`src/lib.rs`, `src/pemfile.rs`, README). The record is `docs/security-models/verification/crates.json`.

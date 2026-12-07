# @codemod-models/rustls-pemfile-2

rustls-pemfile: decodes typed PEM certificate and key sections to DER. It does not verify signatures or validate keys.

```ts
import { rustlsPemfile } from "@codemod-models/rustls-pemfile-2";
const crates = rustlsPemfile().security();
```

The inventory reports `certs` and `csr` as `cert-parse`, and `private_key`, `rsa_private_keys`, `pkcs8_private_keys`, `ec_private_keys`, and `public_keys` as `key-import`. These are format boundaries: no specific algorithm or size is inferred. Generic item readers are not reported because they don't select a certificate or key section.

`certs`, `private_key`, `csr`, `crls`, `rsa_private_keys`, `pkcs8_private_keys`, `ec_private_keys`, `public_keys`, `read_one`, `read_all` and `read_one_from_slice` decode PEM sections into `rustls-pki-types` DER values. Encrypted keys are not supported. 2.2.0 is a thin layer over `rustls-pki-types`' PEM API.

Verified against rustls-pemfile 2.2.0 (`src/lib.rs`, `src/pemfile.rs`, README). The record is `docs/security-models/verification/crates.json`.

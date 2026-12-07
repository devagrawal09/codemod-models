# @codemod-models/pem-3

pem 3: PEM decoder and encoder. `parse` / `parse_many` are key or certificate material when the PEM tag says so. The bytes carry the algorithm. `encode` only frames bytes.

```ts
import { pem } from "@codemod-models/pem-3";
const crates = pem().security();
```

A tag in the same statement marks the call:

| Tag in the statement | Record |
| --- | --- |
| `RSA PRIVATE KEY` | RSA |
| `EC PRIVATE KEY` | EC private key, curve in the bytes, usage not specified |
| `OPENSSH PRIVATE KEY` | OpenSSH private key, type in the blob |
| `PRIVATE KEY` | private key, algorithm in the bytes |
| `PUBLIC KEY` | public key, algorithm in the bytes |
| `CERTIFICATE` | X.509 certificate |
| no tag | key-material parse, the tag decides and is not in this statement |

Any other tag is not a key. The Rust pass still records `parse` (the name is a parse); the note says the tag decides.

Verified against pem 3.0.5 (`src/lib.rs:404` `parse`, `:479` `parse_many`, `:495` `encode`).

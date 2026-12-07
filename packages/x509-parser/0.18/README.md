# @codemod-models/x509-parser-0.18

x509-parser: X.509 certificate, CRL and CSR parsing, with an optional single-signature check. The certificates carry the algorithms.

```ts
import { x509Parser } from "@codemod-models/x509-parser-0.18";
const crates = x509Parser().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`x509_parser`), its kind (`pki`: the parsed certificates and keys carry the algorithms, so every record is X.509 with the algorithm unknown in code), and the ASN.1, time, name, extension and error paths that are not a public-key operation.

`verify_signature` (on `X509Certificate`, `CertificateRevocationList`, and `verify::verify_signature`) needs the non-default `verify` (ring) or `verify-aws` (aws-lc-rs) feature. It checks one signature with the issuer's `SubjectPublicKeyInfo` (`None`: the certificate's own key, for a self-signed root) and nothing else: no chain, validity period or name check (`src/certificate.rs:85-108`). It accepts RSA PKCS#1 v1.5 with SHA-1 / SHA-256 / SHA-384 / SHA-512, RSA-PSS, ECDSA P-256 / P-384 with SHA-256 / SHA-384, and Ed25519 (`src/verify.rs:25-95`); any other signature algorithm, including ML-DSA, is an error. The table is in `crypto` (`VERIFIABLE`) for the concept to use; the Rust pass reads `rust` only, so the record says `verify`, X.509, algorithm unknown.

Not reached by the Rust pass: the documented `use x509_parser::prelude::*;` (a wildcard import the pass does not bind) and bare imported functions (`parse_x509_pem(pem)` after `use x509_parser::pem::parse_x509_pem`, fixture line 15); crate-qualified calls (`x509_parser::parse_x509_certificate(der)`) and `X509Certificate::from_der` are reached.

Versions: 0.18 is the most downloaded line (crates.io all-time 0.18 90M, 0.16 68M, 0.17 38M); only 0.18.1 was read.

Verified against x509-parser 0.18.1 (`src/lib.rs`, `src/prelude.rs`, `src/certificate.rs`, `src/verify.rs`, `src/pem.rs`, `src/revocation_list.rs`, `Cargo.toml` features, `README.md`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

# @codemod-models/node-forge-1

node-forge: RSA and Ed25519 keys, X.509 certificates, PKCS and TLS in JavaScript; which calls are public-key operations and what fixes their algorithm.

`nodeForge().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: RSA key generation (`bits`), RSA key import and their `encrypt`, `decrypt`, `sign`, `verify`; `pki.ed25519.*` (also reached as `ed25519.*`); RSA-KEM (`kem.rsa.create`); certificates (`createCertificate`, `certificateFromPem`, `verifyCertificateChain`); PKCS#12 and PKCS#7; `tls.createConnection`.
- **Out of scope**: `md.*`, `hmac.*`, `cipher.*`, `random.*`, `util.*`, `pkcs5.pbkdf2`.
- `rsa.generateKeyPair(bits)` with a positional size is recognised as RSA, but its size is read only from the options form (`{ bits }`).
- Verified against node-forge 1.4.4 (`lib/`) and @types/node-forge 1.3.14; see `docs/security-models/verification/crypto-kms.json`.

It knows only `node-forge`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.4.4; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

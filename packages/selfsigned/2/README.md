# @codemod-models/selfsigned-2

selfsigned 2: self-signed X.509 certificates with RSA keys; the key size and hash options, or their defaults (RSA 1024, SHA-1), fix the algorithm.

`selfsigned().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `generate(attrs, options, done?)` (synchronous, or with a callback) generates an RSA key pair with node-forge and a certificate signed with it, recorded as RSA key generation with the size from `options.keySize`.
- **Defaults** (`index.js`):
  - RSA only; `keySize` 1024 (`:187`): `generate()` without `keySize` makes a 1024-bit RSA key.
  - The certificate is signed with SHA-1 unless `algorithm` is exactly `"sha256"` (`:17-24,105`).
  - A client certificate (`clientCertificate: true`) gets an RSA key of `clientCertificateKeySize` or 1024 bits (`:129`), signed by the root key with no digest argument, so node-forge's default (`:155`).
  - With `keyPair` the given PEM keys are imported instead of generated (`:201-204`).
- The most-used major (npm downloads, last week: 2.x about 15.8M, 5.x about 11.0M). See the 5 model for the differences.
- Verified against selfsigned 2.4.1 (`index.js`, `index.d.ts`, README); see docs/security-models/verification/crypto-tier2.json.

It knows only `selfsigned`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape, through default, namespace and named, aliased imports (`import { generate as makeCert }`). It does
not check that the table is complete.

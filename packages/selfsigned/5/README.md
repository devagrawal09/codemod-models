# @codemod-models/selfsigned-5

selfsigned 5: self-signed X.509 certificates; the key type, size, curve and hash options, or their defaults (RSA 2048, SHA-1), fix the algorithm.

`selfsigned().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `generate(attrs, options)` (async) generates a key pair and a certificate signed with it, recorded as key generation: `options.keyType` (`rsa` or `ec`, read with this library's table), `options.keySize` (RSA modulus) and `options.curve` (`P-256`, `P-384`, `P-521`).
- **Defaults** (`index.js`):
  - `keyType` `"rsa"` (`:552`), RSA `keySize` 2048 (`:65`), EC `curve` `"P-256"` (`:56,553`).
  - The certificate's signature hash is `algorithm`, default `"sha1"`: `generate()` with no options signs RSASSA-PKCS1-v1_5 with SHA-1 (`:24-35,53,324`). Only `sha256`, `sha384` and `sha512` select another hash.
  - A client certificate (`clientCertificate`) takes the main key type, `keySize` 2048 and the main `algorithm` or SHA-1 unless set (`:420-425`).
  - With `keyPair` the given PEM keys are imported instead of generated; with `ca` the CA's key signs (its type follows `keyType`).
  - A call with no `keyType` and no `keyPair` takes the RSA 2048 / SHA-1 default as a rule, marked as a library default. A passed `keyType`, even one that is not a literal, does not: it may be `ec`.
- Differences from the 2 model: 5.x is built on Web Crypto and @peculiar/x509 (2.x on node-forge), `generate` is async only, adds EC keys (`keyType`, `curve`), raises the default RSA size from 1024 to 2048, and adds SHA-384/512; the default hash is still SHA-1.
- Verified against selfsigned 5.5.0 (`index.js`, `index.d.ts`, README); see docs/security-models/verification/crypto-tier2.json.

It knows only `selfsigned`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape, through default, namespace and named, aliased imports (`import { generate as makeCert }`). It does
not check that the table is complete.

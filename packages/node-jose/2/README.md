# @codemod-models/node-jose-2

node-jose: JWK, JWS and JWE; `fields.alg` or a signatory's `header.alg` fixes the algorithm, otherwise the key's first algorithm is used.

`nodeJose().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `JWK.createKey(kty, size|crv, props)` and `JWK.createKeyStore().generate` (kty `RSA` / `EC`; `oct` is symmetric; size or curve from argument 2), `JWK.asKey`, `keystore.add`, `JWK.asKeyStore`, `key.toPEM`; `JWS.createSign` (`opts.fields.alg`, the signatory's `header.alg`, else the key), `JWS.createVerify` / `canYouSee` and `.verify` (`algorithms` allow-list, else the key); `JWE.createEncrypt` (`fields.alg`, the recipient's `header.alg`, else the key), `JWE.createDecrypt` and `.decrypt`; the low-level `JWA.sign`, `verify`, `encrypt`, `decrypt` (the `alg` argument, JWA names).
- **Defaults**:
  - `createKey("RSA")` and `generate("RSA")` without a size are a rule: 2048 bits, marked as a library default. node-jose passes `bits: size` (`lib/jwk/rsakey.js:259-277`) and node-forge fills 2048 when that is undefined (node-forge 1.4.4 `lib/rsa.js:950-951`). A call with no `kty` does not take it.
  - `createKey("EC")` without a curve throws (`lib/jwk/eckey.js:263-266`, `lib/deps/ecc/index.js:45-49`), although the keystore documentation says P-256 (`lib/jwk/keystore.js:226-233`). That documented default is not a rule.
  - `createSign` without an `alg` uses the key's first signing algorithm (`lib/jws/sign.js:307-308`): RS256 for RSA, ES256/ES384/ES512 by curve for EC, HS256 for oct. `SignOptions.alg` in @types/node-jose is not read.
  - `createEncrypt` without an `alg` uses the key's first wrapping algorithm (`lib/jwe/encrypt.js:616-618`): RSA-OAEP for RSA, ECDH-ES for EC; content encryption defaults to A128CBC-HS256 (`lib/jwe/defaults.js:31-36`).
  - `createVerify` and `createDecrypt` accept every algorithm the key supports unless `algorithms` is given (`lib/jws/verify.js:14-17`, `lib/jwe/decrypt.js:14-16`).
- **Post-quantum safe**: nothing; node-jose 2 has RSA and EC (P-256/P-384/P-521) only, and no OKP keys.
- **Out of scope**: `JWA.digest`, `JWA.derive`, `util.randomBytes` and `parse*` (no verification); `util.*` encoders and `JWK.isKey` / `isKeyStore` are inert.
- `types`: receivers declared as `JWK.Key`, `JWK.KeyStore`, `JWS.Verifier` and `JWE.Decryptor` are read as the values those calls make.
- Verified against node-jose 2.2.0 (`lib/index.js`, `lib/jwk/*.js`, `lib/jws/*.js`, `lib/jwe/*.js`, `lib/algorithms/index.js`) and @types/node-jose 1.1.13; see `docs/security-models/verification/crypto-tier2.json`.

It knows only `node-jose`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` calls each API path in the table, plus a default and an aliased named import: it checks that each API path is reached from code of the documented shape. It does not check that the table is complete.

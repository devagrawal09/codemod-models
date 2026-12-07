# @codemod-models/noble-post-quantum-0.7

@noble/post-quantum 0.7: ML-KEM, ML-DSA, SLH-DSA, Falcon and hybrid KEMs; each export is one parameter set, so the name fixes the algorithm.

`noblePostQuantum().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: every export is one parameter set, so the name fixes the algorithm.
  - `ml-kem.js`: `ml_kem512`, `ml_kem768`, `ml_kem1024` (`keygen`, `getPublicKey`, `encapsulate`, `decapsulate`; `prepare(publicKey)` and its `encapsulate` / `decapsulate`): family `ML-KEM`.
  - `ml-dsa.js`: `ml_dsa44`, `ml_dsa65`, `ml_dsa87` (`keygen`, `getPublicKey`, `sign`, `verify`, `internal.*`, `prehash(hash).sign` / `verify` as HashML-DSA): family `ML-DSA`.
  - `slh-dsa.js`: the twelve `slh_dsa_{sha2,shake}_{128,192,256}{f,s}` sets (the same methods, `prehash` as HashSLH-DSA): family `SLH-DSA`.
  - `falcon.js`: `falcon512`, `falcon512padded`, `falcon1024`, `falcon1024padded` (and `attached.seal` / `attached.open`): family `FN-DSA` (Falcon).
  - `hybrid.js`: the presets `ml_kem768_x25519` (X-Wing), `ml_kem768_p256`, `ml_kem1024_p384`, `KitchenSink_ml_kem768_x25519`, `QSF_ml_kem768_p256`, `QSF_ml_kem1024_p384`. `combineKEMS`, `combineSigners`, `QSF`, `createKitchenSink`, `_ecdhKem` and `ecSigner` build a composite from components passed in, so the components decide (no algorithm rule; the record stays `needs_validation`).
  - `webcrypto.js`: async ML-KEM-512/768/1024 and X-Wing wrappers over the runtime's Web Crypto.
- **No defaults to record**: no API takes an algorithm or a size; the export picks the parameter set.
- **Post-quantum safe**: ML-KEM, ML-DSA, SLH-DSA, Falcon (FN-DSA) and every hybrid preset.
- **Hybrids are recorded with family `ML-KEM`** and both parts in `algorithm` and `parameters` (`X-Wing (ML-KEM-768 + X25519)`, `ML-KEM-768+X25519`). A hybrid KEM's shared secret stays secret while either component holds, so it is quantum-safe as long as ML-KEM is; family `ML-KEM` makes the crypto inventory mark it `post_quantum`, while a separate `hybrid` family would be marked `vulnerable`. The classical part is still named in the record.
- **`key_bits`** of a post-quantum asset is `null`, as everywhere else in the repository (the shared JWA and Web Crypto vocabularies, the KMS tables, `rcgen-0.14`, `aws-lc-rs-1`): a post-quantum key size is a parameter set, not a bit count. The parameter set is in `algorithm` and `parameters`, so the record names it exactly; the crypto inventory still marks such a record `needs_validation` ("key size is not shown in code") until the concept treats a named post-quantum parameter set as a fixed size.
- **Falcon**: family `FN-DSA` (the FIPS 206 draft name); `crypto-inventory-1` marks it `post_quantum`.
- **Out of scope**: `utils.js` (`randomBytes` is random; byte helpers are inert), `expandSeedXof`. The package root exports nothing (`index.d.ts`: `export {}`), and the `exports` map lists only the `.js` subpaths, so `modules` holds those.
- Verified against @noble/post-quantum 0.7.1 (`package.json` exports, `*.d.ts`, `hybrid.js`, README); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `@noble/post-quantum`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` calls each API path in the table, plus a named and an aliased import: it checks that each API path is reached from code of the documented shape. It does not check that the table is complete.

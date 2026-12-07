# @codemod-models/secp256k1-4

secp256k1: ECDSA and ECDH on the one curve secp256k1; the library fixes the algorithm of every call.

`secp256k1().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations** (all fixed to secp256k1, 256-bit): `ecdsaSign` (sign), `ecdsaVerify` and `ecdsaRecover` (verify), `ecdh` (ECDH key agreement), `publicKeyCreate` (key-export: the public key of a private key).
- **Other secp256k1 operations**, recorded with the curve so the inventory still lists them: `privateKeyVerify`, `publicKeyVerify`, `publicKeyConvert`, `privateKeyNegate`, `privateKeyTweakAdd`, `privateKeyTweakMul`, `publicKeyNegate`, `publicKeyCombine`, `publicKeyTweakAdd`, `publicKeyTweakMul` (key checks, re-encoding, tweak derivation), `signatureNormalize`, `signatureExport`, `signatureImport` (signature encodings).
- **Out of scope**: `contextRandomize` (seeds side-channel blinding with random bytes).
- **Defaults**: `ecdh` without `options.hashfn` returns SHA-256 of the compressed shared point (`lib/elliptic.js:429-432`; the native addon uses `secp256k1_ecdh_hash_function_sha256`, `src/secp256k1.cc:516`). Key encodings default to compressed (`compressed = true`, `lib/index.js:118,133,302`). None of these change the algorithm or the key size.
- **No key generator**: a private key is 32 random bytes checked with `privateKeyVerify` (`README.md:62-68`).
- The package has no `exports` map, so `secp256k1/elliptic` (the pure-JS build) resolves too; it is a path under `secp256k1` and reaches the same table.
- Not in the table: `privateKeyExport`, `privateKeyImport`, `privateKeyModInverse`. @types/secp256k1 4.0.7 still declares them (`index.d.ts:44,49,59`), but 4.x does not have them (`lib/index.js:56-354`); they were 3.x functions.
- The most-used major (about 2.59M of 5.11M weekly downloads, against 1.85M for 5). 4.0.5 has the same `lib/` and `API.md` as 5.0.2 (`@codemod-models/secp256k1-5`).
- Verified against secp256k1 4.0.5 (`index.js`, `elliptic.js`, `lib/index.js`, `lib/elliptic.js`, `src/secp256k1.cc`, `API.md`, `README.md`) and @types/secp256k1 4.0.7 (`index.d.ts`); see docs/security-models/verification/crypto-tier2.json.

It knows only `secp256k1`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` checks that each API path is reached from code of the documented shape, through a default
import and aliased named imports. It does not check that the table is complete.

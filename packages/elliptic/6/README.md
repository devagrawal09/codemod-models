# @codemod-models/elliptic-6

elliptic: ECDSA, ECDH and EdDSA in JavaScript; the curve name given to `new ec(name)` fixes the algorithm of every key and signature made from it.

`elliptic().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `new ec(curve)` (the curve name: `p192`, `p224`, `p256`, `p384`, `p521`, `secp256k1`, `curve25519`, `ed25519`); on the `ec` value, `genKeyPair`, `keyPair`, `keyFromPrivate`, `keyFromPublic`, `sign`, `verify`, `recoverPubKey`, `getKeyRecoveryParam`; on its key pairs, `sign`, `verify`, `derive` (ECDH), `getPublic`, `getPrivate`. Each takes its curve from the `ec` value it was made from. `new eddsa("ed25519")` and its `sign`, `verify`, `keyFromSecret`, `keyFromPublic`, `makeSignature` and key-pair methods are Ed25519 (the constructor accepts no other curve).
- **Curves**: `curve25519` is a Montgomery curve, recorded as X25519 (only `derive` works on it); `ed25519` under `ec` is ECDSA-style signing over the Edwards curve, not EdDSA, recorded as such. `derive` is recorded with the curve the `ec` table gives (ECDSA family for the Weierstrass curves) and the key-agreement operation.
- **Defaults**: there is no default curve: `new ec()` without a name or preset throws (`lib/elliptic/ec/index.js:18-29`). The DRBG hash is the curve's (`ec/index.js:39`) and `genKeyPair` draws its entropy from `brorand` when none is given (`ec/index.js:55-65`); neither changes the algorithm.
- **Out of scope**: `rand` (random bytes). Inert: `utils.*`, the curve classes `curve.base`/`short`/`mont`/`edwards`, `curves.PresetCurve`, and the `eddsa` encoding helpers (`encodePoint`, `decodePoint`, `encodeInt`, `decodeInt`, `hashInt`, `isPoint`).
- Not read: a curve given as a preset object (`new ec(elliptic.curves.p256)`) or as custom curve options; such a call is listed without an algorithm.
- Verified against elliptic 6.6.1 (`lib/elliptic.js`, `lib/elliptic/ec/index.js`, `lib/elliptic/ec/key.js`, `lib/elliptic/eddsa/index.js`, `lib/elliptic/eddsa/key.js`, `lib/elliptic/curves.js`, README) and @types/elliptic 6.4.18; see docs/security-models/verification/crypto-tier2.json.

It knows only `elliptic`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape, through a namespace import and named, aliased imports (`import { ec as EC }`). It does not check
that the table is complete.

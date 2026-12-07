# @codemod-models/noble-curves-1

@noble/curves 1: each export is one curve, and the curve fixes the algorithm of its `sign`, `verify`, `getPublicKey` and `getSharedSecret`.

`nobleCurves().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign`, `verify`, `recoverPublicKey`, `getPublicKey`, `getSharedSecret`, `keygen`, `utils.randomSecretKey`, `utils.randomPrivateKey`, `Signature.fromBytes`/`fromHex`/`fromCompact`/`fromDER`, and `recoverPublicKey` of a signature (`sign(...).recoverPublicKey`, `Signature.fromCompact(...).addRecoveryBit(...).recoverPublicKey`) on `p256`, `p384`, `p521` and their aliases `secp256r1`, `secp384r1`, `secp521r1` (`nist`, and the one-curve subpaths `p256`, `p384`, `p521`), `secp256k1` and `schnorr` (`secp256k1`), `ed25519`, `ed25519ctx`, `ed25519ph`, `x25519`, `edwardsToMontgomeryPub`/`Priv` (`ed25519`), `ed448`, `ed448ph`, `x448`, `edwardsToMontgomeryPub` (`ed448`).
- Each group's `modules` is the subpath code imports, with and without `.js` (1.x code mostly writes `@noble/curves/secp256k1`); the root `@noble/curves` throws on import.
- Differences from the 2 model: 1.x has no brainpool curves and no `webcrypto.js`; it has the `secp*r1` aliases, the `p256`/`p384`/`p521` subpaths, `utils.randomPrivateKey`, `Signature.fromCompact`/`fromDER` and `edwardsToMontgomery*`. `keygen`, `utils.randomSecretKey`, `Signature.fromBytes` and a curve-level `recoverPublicKey` exist only from 1.9 on.
- Not in the table: pairing curves (`bls12-381`, `bn254`), `jubjub`/`babyjubjub`/`pallas`/`vesta` (`misc`, `pasta`), custom curves from `abstract/*`, and the hash-to-curve exports.
- Verified against @noble/curves 1.9.7 (`package.json` exports, `*.d.ts`, `abstract/weierstrass.d.ts`, `abstract/edwards.d.ts`, `abstract/montgomery.d.ts`, `esm/abstract/weierstrass.js`, README). The most-used major (docs/security-models/data/most-used-majors.json); the record is `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `@noble/curves`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.9.7; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

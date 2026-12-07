# @codemod-models/noble-curves-2

@noble/curves: each export is one curve, and the curve fixes the algorithm of its `sign`, `verify`, `getPublicKey` and `getSharedSecret`.

`nobleCurves().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign`, `verify`, `recoverPublicKey`, `getPublicKey`, `getSharedSecret`, `keygen`, `utils.randomSecretKey` and `Signature.fromBytes`/`fromHex` on `p256`, `p384`, `p521` (`nist.js`), `secp256k1` and `schnorr` (`secp256k1.js`), `ed25519`, `ed25519ctx`, `ed25519ph`, `x25519` (`ed25519.js`), `ed448`, `ed448ph`, `x448` (`ed448.js`), the brainpool curves (`misc.js`), and the Web Crypto wrappers of `webcrypto.js`.
- Each group's `modules` is the subpath code imports (with and without `.js`); the root `@noble/curves` exports nothing in version 2. Version 1 names (`secp256r1`, `utils.randomPrivateKey`, `Signature.fromCompact`, `Signature.fromDER`) are gone in 2.
- Not in the table: pairing curves (`bls12-381.js`, `bn254.js`), `jubjub`/`babyjubjub`, FROST, OPRF and hash-to-curve exports.
- Verified against @noble/curves 2.4.0 (`package.json` exports, `*.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `@noble/curves`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.4.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

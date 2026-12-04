# @codemod-models/noble-curves-2

@noble/curves: each export is one curve, and the curve fixes the algorithm of its `sign`, `verify`, `getPublicKey` and `getSharedSecret`.

`nobleCurves().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign`, `verify`, `getPublicKey`, `getSharedSecret` and key generation on `p256`/`secp256r1`, `p384`, `p521`, `secp256k1`, `schnorr`, `ed25519`, `x25519`, `ed448`, `x448`.
- The pairing and hash-to-curve exports are not in the table.

It knows only `@noble/curves`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.4.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

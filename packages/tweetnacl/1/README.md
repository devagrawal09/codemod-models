# @codemod-models/tweetnacl-1

TweetNaCl: `sign` is Ed25519 and `box` is X25519 with XSalsa20-Poly1305; `secretbox`, `hash` and `randomBytes` are not public-key operations.

`tweetnacl().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign`, `sign.detached`, `sign.open`, `sign.detached.verify`, `sign.keyPair*` (Ed25519); `box`, `box.open`, `box.before`, `box.keyPair*`, `scalarMult*` (X25519).
- **Out of scope**: `secretbox*`, `box.after`, `box.open.after` (XSalsa20-Poly1305 with a precomputed key), `hash`, `randomBytes`, `verify`.
- Verified against tweetnacl 1.0.3 (`nacl.d.ts`, README); see `docs/security-models/verification/crypto-kms.json`.

It knows only `tweetnacl`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.0.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

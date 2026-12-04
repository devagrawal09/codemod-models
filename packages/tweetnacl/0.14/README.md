# @codemod-models/tweetnacl-0.14

TweetNaCl 0.14: `sign` is Ed25519 and `box` is X25519 with XSalsa20-Poly1305; `secretbox`, `hash` and `randomBytes` are not public-key operations.

`tweetnacl().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign`, `sign.detached`, `sign.open`, `sign.detached.verify`, `sign.keyPair*` (Ed25519); `box`, `box.open`, `box.before`, `box.keyPair*`, `scalarMult*` (X25519).
- **Out of scope**: `secretbox*`, `box.after`, `box.open.after` (XSalsa20-Poly1305 with a precomputed key), `hash`, `randomBytes`, `verify`.
- Same facts as the 1 model: 0.14.5 has the same `nacl` API (1.0 changed only the `.d.ts` return types of the `open` calls, `false` to `null`). `nacl.util` is a stub that throws in 0.14 (moved to tweetnacl-util); `nacl.lowlevel` is modeled by neither.
- Verified against tweetnacl 0.14.5 (`nacl.d.ts`, `nacl-fast.js`, README, CHANGELOG). The most-used major (docs/security-models/data/most-used-majors.json); the record is `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `tweetnacl`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.14.5; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

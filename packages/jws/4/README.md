# @codemod-models/jws-4

jws: JSON Web Signatures; the header's `alg` fixes the algorithm.

`jws().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `sign` and `createSign` (`header.alg`; `payload` is the signed data), `verify` (the `algorithm` argument; the key is argument 2), `createVerify` (`algorithm`). `decode` and `isValid` do no cryptography.
- **Defaults**: none. `header.alg` and the `algorithm` argument are required: `jws.verify` throws `MISSING_ALGORITHM` without one (`lib/verify-stream.js:44-49`), and `jwa(undefined)` throws in `sign` (`lib/sign-stream.js:30`, jwa 2.0.1 `index.js:256-258`).
- **Algorithms**: `HS256/384/512` (symmetric), `RS*`, `PS*`, `ES256/384/512` and `none` (`index.js:5-10`, jwa 2.0.1 `index.js:256`). jws 4 has no EdDSA and no ES256K.
- **Not in the table**: the stream objects' own `sign()` / `verify()` methods (the streams start signing or verifying by themselves once their inputs close); `ALGORITHMS` is inert.
- 4 is both the latest and the most-used major (about 132M of 159M weekly downloads); 3.x has no package.
- Verified against jws 4.0.1 (`index.js`, `lib/sign-stream.js`, `lib/verify-stream.js`, `readme.md`), its dependency jwa 2.0.1 (`index.js`) and @types/jws 3.2.11 (`index.d.ts`); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `jws`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` checks that each API path is reached from code of the documented shape, through a namespace
import and an aliased named import. It does not check that the table is complete.

# @codemod-models/crypto-js-4

crypto-js: hashes, HMAC, PBKDF2 and symmetric ciphers in JavaScript. It has no public-key operation: every call is outside a public-key inventory.

`cryptoJs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: none public-key. Hashes, `Hmac*`, `PBKDF2`, `EvpKDF`, `lib.WordArray.random`, the `algo.*` hashers and the `encrypt`/`decrypt` of every cipher are `scope: "symmetric"`.
- A per-algorithm module (`crypto-js/sha256`, `crypto-js/aes`) exports that one algorithm: its call is `default` and its cipher methods are `encrypt`/`decrypt`, both listed.
- Encoders (`enc.*`), modes, paddings and formats are inert.
- Verified against crypto-js 4.2.0 (`index.js`) and @types/crypto-js 4.2.2 (`index.d.ts`, the per-module `*.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `crypto-js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/cookie-0.7

cookie 0.7: parses and builds cookie headers; the flags of a Set-Cookie header built with `serialize`.

`cookie().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Switches** (`cookie-flag`): `httpOnly: false`, `secure: false`, `sameSite: "none"` (any case) in the options of `serialize(name, value, options)`.
- Differences from the 2 model: 0.7 has `parse` and `serialize(name, value, options)` (the flags are the third argument), not `parseCookie` / `stringifySetCookie({ name, value, ...flags })`.
- Verified against the source and README of cookie 0.7.2 (`index.js`: `serialize` writes `HttpOnly`, `Secure` only when truthy and lower-cases `sameSite`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-crypto-auth.json`.

It knows only `cookie`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.7.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

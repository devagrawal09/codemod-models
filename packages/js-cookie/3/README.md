# @codemod-models/js-cookie-3

js-cookie: reads and writes cookies in the browser; the flags of a cookie it writes.

`jsCookie().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Switches** (`cookie-flag`): `secure: false` and `sameSite: "none"` in the attributes of `set` and `withAttributes`.
- Everything else is inert.
- Verified against js-cookie 3.0.8 and @types/js-cookie 3.0.6 (`index.d.ts` `CookieAttributes`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `js-cookie`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.0.8; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

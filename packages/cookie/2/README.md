# @codemod-models/cookie-2

cookie 2: parses and builds cookie headers; the flags of a built Set-Cookie header.

`cookie().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Switches** (`cookie-flag`): `httpOnly: false`, `secure: false`, `sameSite: "none"` in the object passed to `stringifySetCookie`.
- cookie 2 has no `serialize`; 1.x code (`serialize(name, value, { httpOnly })`) is not covered by this major.
- Verified against cookie 2.0.2 (`dist/index.d.ts`, `dist/index.js`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `cookie`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.0.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

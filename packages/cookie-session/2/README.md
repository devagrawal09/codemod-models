# @codemod-models/cookie-session-2

cookie-session: middleware that keeps the session in a cookie; it rejects nothing, and its options set the cookie's flags.

`cookieSession().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Not a guard**: `cookieSession(...)` never rejects.
- **Switches** (`cookie-flag`): `secure: false`, `httpOnly: false`, `sameSite: "none"`, and `signed: false` (the session can be forged by the client).
- Verified against cookie-session 2.1.1 (README) and @types/cookie-session 2.0.49 (`index.d.ts` `CookieSessionOptions`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `cookie-session`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.1.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

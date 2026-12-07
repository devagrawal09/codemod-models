# @codemod-models/express-session-1

express-session: session middleware that rejects nothing; its cookie options set the session cookie's flags.

`expressSession().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Not a guard**: `session(...)` never rejects; a route is guarded by code that checks `req.session`.
- **Switches** (`cookie-flag`): `cookie.secure` set to `false` or left out (the cookie is sent over plain HTTP), `cookie.httpOnly: false`, `cookie.sameSite: "none"`.
- Verified against express-session 1.19.0 and @types/express-session 1.19.0 (`index.d.ts` `SessionOptions`, `CookieOptions`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `express-session`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.19.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

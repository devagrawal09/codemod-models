# @codemod-models/cookie-parser-1

cookie-parser: middleware that parses the Cookie header into `req.cookies`; it rejects nothing.

`cookieParser().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Not a guard**: `cookieParser(...)` and its helpers (`signedCookie`, `signedCookies`, `JSONCookie`, `JSONCookies`) reject nothing.
- Verified against cookie-parser 1.4.7 and @types/cookie-parser 1.4.10 (`index.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `cookie-parser`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.4.7; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

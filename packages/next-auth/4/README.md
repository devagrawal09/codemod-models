# @codemod-models/next-auth-4

Auth.js for Next.js (next-auth): `auth()` and `getServerSession()` say who is calling; the `auth` middleware export rejects by its `authorized` callback.

`nextAuth().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `auth()` (v5), `getServerSession()`, `getToken()` read an identity. They are a guard only when the code rejects on a missing session. `withAuth` (v4 middleware) is rejecting middleware.

It knows only `next-auth`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.24.15; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

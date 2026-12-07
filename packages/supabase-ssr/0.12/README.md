# @codemod-models/supabase-ssr-0.12

@supabase/ssr: server and browser clients for supabase-js; the same identity reads and writes.

`supabaseSsr().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `auth.getUser()`, `auth.getClaims()`, `auth.getSession()` on a client from `createServerClient` or `createBrowserClient` read an identity.
- **Sensitive actions**: the same table, storage and admin calls as supabase-js.

It knows only `@supabase/ssr`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.12.7; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

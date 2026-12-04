# @codemod-models/supabase-supabase-js-2

supabase-js: `auth.getUser()` says who is calling; table, storage and admin calls write and delete.

`supabaseSupabaseJs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `auth.getUser()`, `auth.getClaims()`, `auth.getSession()` read an identity. They are a guard only when the code rejects on a missing user.
- **Sensitive actions**: `from(...).insert/update/upsert` write, `.delete` deletes, `rpc` runs a database function, `storage.from(...).upload/remove`, `auth.admin.*` are admin actions.

It knows only `@supabase/supabase-js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.120.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

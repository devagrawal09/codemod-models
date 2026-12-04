# @codemod-models/supabase-supabase-js-2

supabase-js: `auth.getUser()` says who is calling; table, storage and admin calls write and delete.

`supabaseSupabaseJs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `auth.getUser()`, `auth.getClaims()`, `auth.getSession()` read an identity: each resolves to `{ data, error }` and throws nothing on a missing or bad token. They are a guard only when the code rejects on a missing user.
- **Sensitive actions**: `from(...).insert/update/upsert` write, `.delete` deletes, `rpc` runs a database function, `storage.from(...).upload/update/move/copy` write and `remove` deletes, `storage.deleteBucket/emptyBucket` delete, `auth.admin.*` are admin actions.
- Verified against @supabase/supabase-js 2.120.0 (`dist/index.d.mts` for the client; the bundled auth-js, postgrest-js and storage-js code in `dist/umd/supabase.js` for the methods); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `@supabase/supabase-js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.120.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

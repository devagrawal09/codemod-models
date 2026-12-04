# @codemod-models/basic-auth-3

basic-auth: parses the Basic credentials of a request; the caller's code must compare them.

`basicAuth().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `auth(req)` and `auth.parse(header)` read an identity. They are a guard only when the code rejects on a missing or wrong result.

It knows only `basic-auth`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

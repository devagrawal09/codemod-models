# @codemod-models/basic-auth-2

basic-auth 2: reads the Basic credentials of a request; the caller's code must compare them.

`basicAuth().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Guards**: `auth(req)` and `parse(header)` read an identity. They are a guard only when the code rejects on a missing or wrong result.
- Verified against the source of basic-auth 2.0.1 (`index.js`: `module.exports = auth`, `module.exports.parse = parse`).

It knows only `basic-auth`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

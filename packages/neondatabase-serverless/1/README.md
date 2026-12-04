# @codemod-models/neondatabase-serverless-1

Neon's serverless driver: the `neon()` tag binds its values; `query`, `unsafe` and the pg-compatible `Pool` and `Client` take SQL text.

`neondatabaseServerless().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `neon().query` and `neon().unsafe` (the text), `query` on `Pool`, `Client` and a checked-out client (the text, or `text` of a query config).
- **Sensitive actions**: every query is `db-raw`.

It knows only `@neondatabase/serverless`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.2.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

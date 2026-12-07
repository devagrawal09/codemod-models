# @codemod-models/pg-8

node-postgres 8 as the security models see it. `pg().security()` returns the library's facts:

- **Sinks**: `query(text, values)` on a `Pool`, a `Client` and a checked-out client runs `text` as SQL. `values`
  are bound parameters and are never a sink. A query config's `text` is the same, and so is the text of
  `new Query(text, values)` submitted with `query`.
- **Sanitizers**: `escapeLiteral`, `escapeIdentifier`.
- **Sensitive actions**: every `query` is `db-raw`; the statement's first keyword decides whether it writes.

The facts are verified against pg 8.23.1 and @types/pg 8.23.1 (`docs/security-models/verification/sql-nosql.json`).

It knows only `pg`. Where a string comes from, and whether a route is guarded, is for a workflow to combine.

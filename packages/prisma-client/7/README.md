# @codemod-models/prisma-client-7

Prisma Client: model queries and the `$queryRaw` tag bind values; the `Unsafe` raw methods and `Prisma.raw` take text as it is.

`prismaClient().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: `$queryRawUnsafe`, `$executeRawUnsafe` (the first argument), `Prisma.raw`.
- **Sanitizers**: the `Prisma.sql` tag, `Prisma.join`.
- **Sensitive actions**: `create*`, `update*`, `upsert` write; `delete*` deletes; `find*`, `count`, `aggregate`, `groupBy` read; `$executeRaw*` is `db-raw`.
- **Callbacks**: the function passed to `$transaction` receives a client.

It knows only `@prisma/client`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.10.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

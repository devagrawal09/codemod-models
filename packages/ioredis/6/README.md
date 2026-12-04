# @codemod-models/ioredis-6

ioredis: commands that write keys and commands that delete them.

`ioredis().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: write commands are `db-write`, delete commands are `db-delete`, on a `Redis` or `Cluster` client and on a `pipeline()` or `multi()` of it.
- **Sinks**: `eval` runs a Lua script and `defineCommand(name, { lua })` defines one (code), on a `Redis` or `Cluster` client. `evalsha` takes a script's hash, not its text, and is not a sink.
- Verified against ioredis 6.1.1 (`built/utils/RedisCommander.d.ts`, `built/transaction.d.ts`, `built/index.d.ts`); see `docs/security-models/verification/sql-nosql.json`.

It knows only `ioredis`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.1.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

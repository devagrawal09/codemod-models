# @codemod-models/redis-6

node-redis: commands that write keys and commands that delete them.

`redis().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: write commands are `db-write`, delete commands are `db-delete`, under their camel-case (`hSet`) and raw (`HSET`) names, on a client, a cluster, a pool, a sentinel and a `multi()` of a client; the RedisJSON `json.set`, `json.merge`, `json.mSet` write and `json.del`, `json.forget`, `json.clear` delete.
- **Sinks**: `eval` / `EVAL` and `sendCommand` (code).
- The `redis` package re-exports `@redis/client`. The core command names (both forms) are verified against `@redis/client` 6.4.0 (`dist/lib/commands/index.d.ts`); `createClient`, `createCluster`, `createClientPool`, `createSentinel` and the `json` commands against redis 6.4.0 (`dist/index.d.ts`); see `docs/security-models/verification/sql-nosql.json` and `majors-injection-stores.json`.

It knows only `redis`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.4.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

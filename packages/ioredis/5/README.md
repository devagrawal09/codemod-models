# @codemod-models/ioredis-5

ioredis 5: commands that write keys and commands that delete them; `eval` and `defineCommand` take Lua.

`ioredis().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: write commands are `db-write`, delete commands are `db-delete`, on a `Redis` or `Cluster` client and on a `pipeline()` or `multi()` of it.
- **Sinks**: `eval` runs a Lua script and `defineCommand(name, { lua })` defines one (code), on a `Redis` or `Cluster` client. `evalsha` takes a script's hash, not its text, and is not a sink.
- Same facts as ioredis 6 (`RedisCommander.d.ts` of 6.1.1 only adds commands outside these lists).
- Verified against ioredis 5.11.1 (`built/index.d.ts`, `built/index.js`, `built/utils/RedisCommander.d.ts`, `built/utils/Commander.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `ioredis`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 5.11.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/redis-4

node-redis 4: commands that write keys and commands that delete them.

`redis().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: write commands are `db-write`, delete commands are `db-delete`, under both names, on a client, a cluster and a `multi()` of a client; the RedisJSON `json.set`, `json.merge`, `json.mSet` write and `json.del`, `json.forget` delete.
- **Sinks**: `eval` and `sendCommand` (code).
- redis 4 has no `createClientPool` or `createSentinel` (5 and later), and its RedisJSON module has no `clear`. A client made with `legacyMode: true` answers to the v3 lower-case names (`hset`); those are not modeled.
- redis 4.7.1 depends on `@redis/client` 1.6.1, which is not vendored (the vendored one is 6.4.0): the core command names follow the README (camel-case and raw names, `sendCommand`, `multi`) and are unverified against 1.x types. `createClient`, `createCluster` and the `json` commands are verified against redis 4.7.1 (`dist/index.d.ts`).
- The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `redis`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.7.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/orpc-1-to-2

Migrates oRPC 1 code and packages to oRPC 2 (`2.0.0-beta.54`). It is a codemod
package: `workflow.ts` runs the whole migration, and `src/` exports the helpers
it is built from, so other workflows can compose them. Helpers read with
[`@codemod-models/orpc-1`](../1) and are checked against
[`@codemod-models/orpc-2`](../2); the two models don't know about each other.

```bash
codemod run @codemod-models/orpc-1-to-2                       # or, from a checkout: codemod run packages/orpc/1-to-2
codemod run @codemod-models/orpc-1-to-2 --param version=^2.0.0 # another oRPC 2 range
```

## The workflow

1. **Read oRPC 1 error statuses** from every file that imports `@orpc/*`, and
   give each code one status (oRPC 2 sets statuses per handler, oRPC 1 set them
   where errors were thrown).
2. **Move the code to oRPC 2.** Every file the oRPC 1 model reads goes through
   `migrateFile` with those statuses. A site it can't rewrite safely stays as
   it was and is reported.
3. **Move the `@orpc` packages to oRPC 2.** Every `@orpc/*` dependency is bumped
   (or renamed, for packages oRPC 2 merged), and the packages the new code
   imports (`@orpc/openapi` for `openapi`, `@orpc/publisher`...) are added to
   the package of each file that needs them.

The output is `{ changed, leftForYou }`: the files changed, and what it left for
a person as `file:line: reason`. It keeps oRPC 1's behavior where oRPC 2 changed a
default (batch mode, retries, CORS origins, error statuses, OpenAPI version)
and says so where a person should revisit it.

## Helpers

Each takes a file's root and returns `{ changes, packages, manual }`:
edits for `commitChanges()`, packages the new code imports, and `file:line`
notes. None commits. `migrateFile(root, { errorStatuses })` runs them all;
`readErrorStatuses` and `mergeErrorStatuses` give the statuses across files
(`collectErrorStatuses(roots)` for files read in one step), and
`migrateProject(roots)` runs everything in one function step and commits.

| Helper | Before (oRPC 1) | After (oRPC 2) |
| --- | --- | --- |
| `migrateImports` | `ClientRetryPlugin`, `CORSPlugin`, `EventPublisher` from `@orpc/server`, `@orpc/react-query` | `RetryLinkPlugin`, `CORSHandlerPlugin`, `MemoryPublisher` from `@orpc/publisher/memory`, `@orpc/tanstack-query` |
| `migrateBuilders` | `.route(r)`, `.prefix(p)`, `.tag(t)`, `m.concat(n)`, `.mapInput(f)`, `.use(m, f)`, `lazy(l)` | `.meta(openapi(r))`, `.meta(openapi.prefix(p))`, `.meta(openapi({ tags: [t] }))`, `m.use(n)`, `.adaptInput(f)`, `.use(m.adaptInput(f))`, `os.lazy(l)` |
| `migrateMiddlewareOutput` | `(opts, input, output) => output(v)` | `(opts, input, done) => done({ output: v })` |
| `collectErrorStatuses` | `new ORPCError('OUT_OF_STOCK')` (500 in oRPC 1) | `{ OUT_OF_STOCK: 500 }` (oRPC 2 would answer 400) |
| `stripErrorStatuses` | `new ORPCError('BUSY', { status: 503 })` | `new ORPCError('BUSY')` |
| `addHandlerErrorStatuses` | `new RPCHandler(router)` | `new RPCHandler(router, { errorStatuses: { ...COMMON_ERROR_STATUSES, BUSY: 503 } })` |
| `migrateLinks` | `new RPCLink({ url: 'https://api.x.com/rpc', clientInterceptors })` | `new RPCLink({ origin: 'https://api.x.com', url: '/rpc', transportInterceptors })` |
| `migratePlugins` | `new BatchLinkPlugin({ groups, exclude })`, `new ClientRetryPlugin()`, `new CORSPlugin()` | `{ groups, filter: (o) => !(...), mode: 'streaming' }`, `{ default: { shouldRetry: true } }`, `{ origin: (origin) => origin }` |
| `migrateHandlers` | `{ rootInterceptors }` | `{ routingInterceptors }` |
| `migrateQueryUtils` | `{ path: ['shop'] }`, `.experimental_streamedOptions({ queryFnOptions })` | `{ prefix: 'shop' }`, `.streamedOptions({ fnOptions })` |
| `migrateOpenAPIGenerator` | `new OpenAPIGenerator({ schemaConverters })`, `generate(r, { info, exclude })` | `{ converters }`, `generate(r, { version: '3.1.1', base: { info }, filter: (contract, path) => !(...) })` |
| `reportSafeResults` | `const [error, data, isDefined] = await safe(...)` | reported: the third element is `definedError` now |
| `migrateDependencies(range, needed)` | `@orpc/server ^1`, `@orpc/react-query` | `@orpc/server ^2.0.0-beta.54`, `@orpc/tanstack-query` |

```ts
import { step, commitChanges } from "codemod/workflow";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { migrateBuilders } from "@codemod-models/orpc-1-to-2";

// Only the route() → meta(openapi()) part of the migration.
await step("Routes to openapi meta", () => {
  for (const root of orpc1({ checkVersion: false }).orpcFiles()) commitChanges(migrateBuilders(root).changes);
});
```

## Reported, not rewritten

- `@orpc/react` (now `@orpc/next`), `@orpc/experimental-*`, and `@orpc/zod`'s Zod 3 converter.
- Exports oRPC 2 dropped: `SimpleCsrfProtection*Plugin`, `StrictGetMethodPlugin`, `experimental_ZodSmartCoercionPlugin`.
- `$route`, `$meta`, `$input`; `defined: true` on a thrown error; a `.route()` whose `tags` an
  earlier route set (oRPC 1 replaced them, oRPC 2 appends).
- A middleware's `output` passed somewhere other than a call; `.use(inlineMiddleware, mapInput)`.
- A link `url` that isn't a literal, a template or `x + '/path'`; a custom link `fetch`.
- Handler options oRPC 2 dropped or reshaped (`adapterInterceptors`, `customJsonSerializers`,
  `eventIteratorKeepAlive*`, `strictGetMethodPluginEnabled`), and a handler that already sets `errorStatuses`.
- A code thrown with two statuses (oRPC 2 gives a code one status per handler).
- `commonSchemas`, a multi-segment query `path`, `experimental_defaults`, `MemoryPublisher.publish`
  (it returns a promise now), and the CORS origin it kept wide open.

Specs: `CODEMOD_BINARY=<engine/2.1 build> npm test`. Gaps: [GAPS.md](GAPS.md).

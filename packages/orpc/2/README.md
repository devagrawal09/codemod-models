# @codemod-models/orpc-2

A JSSG model of [oRPC](https://orpc.dev) 1: builders, procedures, routers (lazy ones included),
clients and their calls linked back to the procedures they reach, links, handlers, plugins and
errors, plus edits that rename a procedure across server and client, set routes, add middleware
and rename error codes. Built only on public jssg APIs (`codemod/ast-grep`, `codemod/ast-edit`,
`codemod/files`, `codemod/deps`).

It covers oRPC **2.x**, built and specified against `2.0.0-beta.54` (`@orpc/server`, `@orpc/client`, `@orpc/contract` and the packages around
them, such as `@orpc/tanstack-query` and `@orpc/openapi`). The major is read from each package's
manifest; another major throws unless you pass `{ checkVersion: false }`.

## A codemod that uses it

[`examples/rename-procedure`](examples/rename-procedure) renames a procedure in its router and in
every client call that reaches it:

```ts
import { commitChanges, step } from "codemod/workflow";
import { orpc } from "@codemod-models/orpc-2";

export default async function main({ params }) {
  await step("Rename the procedure", () => {
    const path = params.from.split(".");
    const model = orpc();
    const [router] = model.findRootRouters().filter((r) => model.entryAt(r, path));
    commitChanges(model.renameProcedure(router, path, params.to));
  });
}
```

```sh
codemod run ./examples/rename-procedure --param from=planet.find --param to=lookup
```

Before:

```ts
// src/server/planets.ts
export const find = publicProcedure.input(z.object({ id: z.string() })).meta(openapi({ method: 'GET', path: '/planets/{id}' })).handler(...)
export const planetsRouter = { find, create: protectedProcedure.handler(...) }
// src/server/root.ts
export const appRouter = createRouter({ planet: planetsRouter, admin: os.lazy(() => import('./admin')) })
export type AppRouter = typeof appRouter
// src/client/orpc.ts
export const client: RouterClient<AppRouter> = createORPCClient(link)
export const orpc = createRouterUtils(client)
// src/client/Planet.tsx
useQuery(orpc.planet.find.queryOptions({ input: { id } }))
client.planet.find({ id })
```

After: the router entry becomes `lookup: find`, and both client calls become `planet.lookup`.
The client file names no router: the model finds it through the client's `RouterClient<AppRouter>`
type, the `AppRouter` alias, the `createRouter` identity wrapper and the imported sub-router.

## Using the model

Call `orpc()` inside a step (a function step or a `forEachFile` callback) and destructure what you
need.

```ts
const { findProcedures, findClientCalls, procedureOfCall, callersOf } = orpc();
```

| Option | Meaning |
| --- | --- |
| `checkVersion` | `false` reads packages that declare another major (a migration writing new code). |

### Reading

| Helper | Returns |
| --- | --- |
| `projects`, `projectOf(node)` | Packages that declare oRPC 2, deepest first: `{ dir, packages, version, major }`. |
| `apiOf(node)`, `findApiUses(node)` | The oRPC export a name means (`{ name, module }`), through aliases, namespace imports and barrels. A local `os` is never oRPC's. |
| `chainOf(expr)` | A builder expression resolved back to `os`, `oc` or `implement(contract)` through consts and functions in any file, with every step. |
| `findProcedures(node)`, `procedureAt(expr)`, `procedureOf(node)` | Procedures: `{ builder, baseNode, handlerNode, inputNode(s), outputNode(s), routeNode, method, path, metaNodes, errorsNodes, middlewareNodes, contractPath, localMethods }`. Inherited steps count; inputs and outputs stack. The route comes from `openapi(...)`, `openapi.method(...)` and `openapi.path(...)` in `.meta()`, merged in order (and from `.route()` where the route extension adds it). |
| `openapiPluginOf(expr)` | An `openapi(...)` meta plugin: its object and fields. |
| `findMiddlewares(node)` | `os.middleware(fn)` (or a builder's), with the const holding it. |
| `findRouters(node)`, `routerOf(expr)`, `routerObjectOf(expr)` | Router objects, through consts, `os.router(...)` and identity wrappers. Entries are `procedure`, `router`, `lazy` or `unknown`. |
| `proceduresOf(router)`, `entryAt(router, path)`, `lazyRouterOf(value)` | Every procedure a router reaches with its key path, across files and lazy imports. |
| `findRootRouters()` | The routers clients and handlers serve, across the oRPC files. |
| `findClients(node)`, `clientOf(expr)`, `routerOfClient(client)` | `createORPCClient`, `createRouterClient`, `createSafeClient` and `createRouterUtils` (or its alias `createTanstackQueryUtils`), with the router each calls (from its type, its router argument or the client it wraps). |
| `findClientCalls(node)` | `client.a.b(input)` and `orpc.a.b.queryOptions({ input })`: `{ client, path, keyNodes, method, inputNode }`. |
| `procedureOfCall(call)`, `callersOf(procedure)`, `callsLookup()` | The server-to-client link: a call's procedure, a procedure's calls in any file, and the same as a jssg `Lookup` (procedure node → call nodes) for `crawl` and `join`. |
| `findLinks(node)`, `findHandlers(node)`, `findPlugins(node)` | `RPCLink`/`OpenAPILink` (origin, url, plugins), `RPCHandler`/`OpenAPIHandler` (adapter, router, plugins, interceptors, `errorStatuses`), and every `new *Plugin()` with its side (`*LinkPlugin` is the client's). |
| `findErrors(node)`, `findErrorDefinitions(node)` | `new ORPCError(code, opts)` and `errors.CODE()` (code, message), and the codes `.errors({...})` defines. Statuses live on the handler's `errorStatuses`. |

### Editing

Edits return `CommitChange[]` and never commit; they throw when they can't do the job safely.

| Helper | Does |
| --- | --- |
| `renameProcedure(router, path, to, { in? })` | Renames the key (`{ find }` becomes `{ lookup: find }`) and that segment in every client call reaching that router. Calls to other routers with the same path stay. |
| `setRoute(procedure, fields)` | Sets fields of the procedure's own `openapi({...})` meta (or `.route({...})`), or adds `.meta(openapi({...}))` before `.handler` and imports `openapi` from `@orpc/openapi`. Values are code. |
| `addMiddleware(procedure, code)` | Adds `.use(code)` right before the handler. Throws on a contract procedure. |
| `renameErrorCode(from, to, { in? })` | Renames a code in `.errors({...})`, `errors.CODE()` and `new ORPCError("CODE")`. |

```ts
const { findProcedures, setRoute, addMiddleware } = orpc();
const [find] = findProcedures(root);
commitChanges([...setRoute(find, { method: "'GET'", path: "'/planets/{id}'" }), ...addMiddleware(find, "rateLimit(10)")]);
// os.input(schema).handler(fn)
// → os.input(schema).meta(openapi({ method: 'GET', path: '/planets/{id}' })).use(rateLimit(10)).handler(fn)
//   with `import { openapi } from '@orpc/openapi'` added
```

See [GAPS.md](GAPS.md) for what the model can't follow yet.

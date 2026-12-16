# @codemod-models/tanstack-start-1

A JSSG model of [TanStack Start](https://tanstack.com/start)'s core: server functions, middleware,
server routes, functions that run on one side only, and Start's config and entries, plus edits
that move code across Start's API changes. It builds on
[`@codemod-models/tanstack-router-1`](../../tanstack-router/1) for routes, links and the route tree, and
uses only public jssg APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`,
`codemod/deps`, `codemod/workflow`).

## Versions

This model is TanStack Start 1. Start's APIs moved inside 1.x. The model reads the installed version from each package's manifest and works out the
**era**, which decides where it reads config from and which API shapes it expects and writes:

| Era | Versions | Config | Server routes | Validator method |
| --- | --- | --- | --- | --- |
| `vinxi` | up to 1.120, or the old `@tanstack/start` package | `app.config.ts` (`tsr.appDirectory`) | `createAPIFileRoute()` | `.validator()` |
| `vite-beta` | 1.121 to 1.131 | vite plugin `tsr: { srcDirectory, routesDirectory }` | `createServerFileRoute().methods()` | `.validator()` |
| `v1` | 1.132 on | vite plugin `srcDirectory`, `router: { routesDirectory, ... }` | `createFileRoute()({ server: { handlers } })` | `.inputValidator()`, then `.validator()` again: the method is `@tanstack/start-client-core`'s, which renamed it back at 1.170.15. The lockfile's core decides; without one, every adapter from 1.170.0 on takes `.validator()` (`@tanstack/react-start` 1.170.0 ships core 1.170.39). |

It covers Start 1.x for whichever adapters it is given. Another major throws unless you pass
`{ checkVersion: false }`, which reads the app as the latest Start 1.

## Core and adapters

This is the core: what is the same in every UI library. It names no library. An **adapter
model** calls it with its adapter (`StartAdapter`: the Start package, earlier names of it, and
the router adapter it renders routes with) and adds the library's side:

| Model | Adds |
| --- | --- |
| [`@codemod-models/tanstack-react-start-1`](../../tanstack-react-start/1) | `@tanstack/react-start` (and its first name, `@tanstack/start`): `router()` as the React router model, the package's entries, React Server Components in the Vite config |
| [`@codemod-models/tanstack-solid-start-1`](../../tanstack-solid-start/1) | `@tanstack/solid-start`: `router()` as the Solid router model, the package's entries, Solid's Vite plugin |

A workflow imports the adapter model of the app's library, which has everything below too. The
[`upgrade-start` example](../../tanstack-react-start/1/examples/upgrade-start) is in the React
adapter.

## Using the model

Call an adapter model (or `tanstackStart({ adapters })`) inside a step (a function step or a
`forEachFile` callback).

| Option | Meaning |
| --- | --- |
| `adapters` | The adapters to look for (`StartAdapter[]`). The adapter models pass their own. |
| `checkVersion` | `false` reads an app whose manifest declares another major, as the latest Start 1. |
| `project` | The package directory to work in when the target has several Start apps. |

Start's directories come from the Start plugin in `vite.config.*` or `rsbuild.config.*`, or from
`app.config.ts` in the vinxi era. Options written as code the model can't read throw and name the
config file.

| Member | What it gives |
| --- | --- |
| `projects` | Each Start app: directory, adapter, version, major, era, the API shapes it takes, `srcDirectory`, config file, entries (router, client, server, start) and its router project. JSON. |
| `projectOf(node)` | The app a node's file belongs to. |
| `project(dir?)` | The one app to work on: the only one, or the one at `dir`. |
| `router(opts?)` | The core TanStack Router model with the app's router options, for routes and `addRoute`/`moveRoute`. An adapter model returns its library's router model here, with links and route hooks. |
| `findServerFns(node)` | `createServerFn()` chains: name, method, options, validator (and which method holds it), middleware, handler. Through aliases, namespace imports and workspace barrels. |
| `serverFnOf(node)` | The server function an identifier names, across files. |
| `findServerFnCalls(node)` | Calls of server functions, directly or through `useServerFn()`, with the `data` they send. |
| `findMiddlewares(node)` | `createMiddleware()` chains with their type (as written, or the version's default), validator, middleware, server and client functions. |
| `findEnvironmentFns(node)` | `createIsomorphicFn()`, `createServerOnlyFn()`, `createClientOnlyFn()`, and `serverOnly()`/`clientOnly()` before 1.132. |
| `findServerRoutes(node)` | Server routes in each shape 1.x has used, with their id, methods and middleware. |
| `migrateValidator(fn, { to? })` | Renames the validator method to the one the app's version takes. |
| `migrateServerRoute(route)` | Moves a `createServerFileRoute` or `createAPIFileRoute` route into `createFileRoute()({ server })`. |
| `addServerRoute(path, handlers, opts?)` | A new route file that answers HTTP methods, in the app's era's shape. |
| `addServerFn(root, name, opts)` | A new server function at the end of a file, with the version's validator method. |

`@codemod-models/tanstack-start-1/tree` exports `generateRouteTrees(projects)`, a shell task for the
workflow body. It runs `tsr generate` with Start's directories, `target` and footer: the footer
of the current tree when there is one, so the regenerated tree keeps it, or the one current Start
writes.

## Writing Start code as text

For a codemod that writes Start code where no Start app is declared yet (a migration onto Start). These are pure: they read nothing and return text or data.

| Piece | Gives |
| --- | --- |
| `apisFor(version, packageName)` | the API names for an exact Start 1.x version (`validator`, `serverRoutes`, `middlewareDefault`); rejects ranges and versions outside 1.x. Applies version cutoffs without checking whether that release exists. |
| `serverFnExpression({ method, validator?, handler, callee? }, apis)` | `createServerFn({ method }).validator(...).handler(...)`, with the validator method `apis` names |
| `serverHandlersOption([[method, handler], ...])` | the value of a file route's `server` option: `{ handlers: { GET: ..., POST: ... } }`; accepts Start's method keys, including `ANY`, with no duplicate keys |
| `vitePlugins(packageName, options?)` | the import and plugin call vite.config needs for a Start package; the adapter models add their library's plugins |
| `nitroServer(recipes, { workdirNote?, outputNote? })` | Docker edits (`@codemod-models/docker-1`) that make server recipes copy and start Nitro's `.output`, for `docker().rewrite()` |

## Limits

- `migrateServerRoute` moves an object of handlers. Handlers built with a function
  (`.methods((api) => ...)`) throw; rewrite them as an object first.
- It doesn't move files: an app moving from the vinxi era (`app/`) to vite keeps its directory
  layout, and `app.config.ts` isn't rewritten into `vite.config.ts`.
- `registerGlobalMiddleware()` isn't moved to `createStart({ requestMiddleware })`.
- The footer for a tree with none to copy is the 1.132+ format.
- `tanstackStart()` reads manifests and configs each time it is called, so calling it in every
  `forEachFile` callback repeats that work per file.

See [GAPS.md](GAPS.md) for the jssg gaps this model works around.

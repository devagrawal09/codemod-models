# @codemod-models/tanstack-router-1

A JSSG model of [TanStack Router](https://tanstack.com/router)'s core: file routes and the route
tree, path syntax, route definitions, loaders, `beforeLoad` and search validation, plus edit
helpers that add, move and remove routes. Built only on public jssg APIs (`codemod/ast-grep`, `codemod/ast-edit`,
`codemod/files`, `codemod/deps`, `codemod/workflow`).

It covers TanStack Router **1.x**, for whichever adapters it is given. The major is read from each
package's manifest; another major throws unless you pass `{ checkVersion: false }`.

## Core and adapters

This is the core: what is the same in every UI library. It names no library. What differs comes
from an **adapter model**, which calls this one with its adapter and adds the library's
components and hooks:

| Model | Adds |
| --- | --- |
| [`@codemod-models/tanstack-react-router-1`](../../tanstack-react-router/1) | `@tanstack/react-router`: `<Link>`, `<Navigate>`, `useNavigate()`, the route hooks, route components as React components |
| [`@codemod-models/tanstack-solid-router-1`](../../tanstack-solid-router/1) | `@tanstack/solid-router`: the same, with accessor reads and route components as Solid components |

A workflow imports the adapter model of the app's library, which has everything below too. The
[`rename-route` example](../../tanstack-react-router/1/examples/rename-route) is in the React
adapter.

An adapter is data (`RouterAdapter`): the package apps import the router from, the names of the
exports that navigate and read route data (`api`), and the component a new route file starts with
(`routeComponent`). `@codemod-models/tanstack-router-1/adapter` exports what adapter models build
on: `findNavigations(node, api)` and `findRouteReads(node, api, hooks?)`.

## Using the model

Call an adapter model (or `tanstackRouter({ adapters })`) inside a step (a function step or a
`forEachFile` callback) and destructure what you need. It finds every package in the target that
declares one of the adapters, with its major and generator options.

```ts
const { findRoutes, findLoaders, addRoute } = tanstackReactRouter();
```

Helpers that work on a node alone (`findRouteDefinitions`, `routeOptionOf`, `findLoaders`,
`findBeforeLoads`, `findSearchValidators`, `setRouteOption`) are also exported on their own, for
models that build on this one, such as TanStack Start.

| Option | Meaning |
| --- | --- |
| `adapters` | The adapters to look for (`RouterAdapter[]`). The adapter models pass their own. |
| `checkVersion` | `false` reads a package whose manifest declares another major. |
| `config` | Generator options to use instead of `tsr.config.json` or the bundler plugin's (TanStack Start passes its own). |
| `project` | The package directory to work in when the target has several router projects. |

Generator options come from, in order: `config`, `tsr.config.json`, the options passed to the
router plugin in `vite.config.*` (or rsbuild, rspack, webpack), then TanStack's defaults. Options
set with code the model can't read (`routesDirectory: path.resolve(...)`) throw and name the file.

### Read helpers

| Helper | Returns |
| --- | --- |
| `projects` | `Project[]`: `{ dir, adapter, packageName, major, config, configSource, ... }`, `adapter` being the `RouterAdapter` the package declares. Plain JSON, so a step can return it. |
| `findRoutes(path?)` | `FileRoute[]` of every project (or the one `path` is in): `{ node, idNode, file, lazyFile, id, fullPath, to, parentId, kind, params, project }`, root first. |
| `routeOf(node)` | The `FileRoute` a node is in, an imported `Route` names, or `getRouteApi('<id>')` names. |
| `findRouteDefinitions(node)` | `createFileRoute`, `createLazyFileRoute`, `createRootRoute(WithContext)`, `createRoute` and `createLazyRoute` calls: `{ node, kind, id, idNode, optionsNode, path, parentNode }`. |
| `routeOptionOf(definition, name)` | The value node of one route option (`loader`, `validateSearch`...). |
| `findLoaders(node)` | `{ node, routeNode, routeId, depsNode, beforeLoadNode }` for each route `loader`. |
| `findBeforeLoads(node)` | `{ node, routeNode, routeId }` for each route `beforeLoad`. |
| `findSearchValidators(node)` | `{ node, routeNode, routeId, middlewaresNode }` for each `validateSearch`. |

Router APIs are recognized through their import binding only: aliases, namespace imports and
re-exports through workspace barrels count; a local function named `createFileRoute` does not. The adapter models read links, navigation and route hooks the same way.

Pure path helpers are exported too: `routeIdOfFile`, `fullPathOfId`, `toOfId`, `paramsOfId`,
`fileForRoutePath`. Their results match TanStack's generator (checked against
`@tanstack/router-generator` 1.169 on a 22-route app: escapes, groups, pathless layouts, index
routes, splats and optional params).

### Edit helpers

Each returns `CommitChange[]` for `commitChanges()`, and throws with the file and the reason when
it can't do the job safely.

| Helper | Does |
| --- | --- |
| `addRoute(path, { layout?, options?, extension?, project? })` | Creates the route file the generator would scaffold (directories, `posts/$postId/comments.tsx`), with the project's quotes and semicolons. Throws if the id or path is taken. `canAddRoute` checks first. |
| `moveRoute(from, to, { only?, project? })` | Moves a route and the routes under it (`only` moves just the one): files, lazy files, ids, every literal `to`/`from`, `useX({ from })` and `getRouteApi()` id in the project, and renamed path params in link `params` and destructured `useParams()`. |
| `removeRoute(id, { project? })` | Deletes the route file and its lazy file. Throws if routes are under it or anything links to it. `canRemoveRoute` checks first. |
| `setRouteOption(definition, name, code)` | Sets or adds one route option. |

```ts
// Before: no route. After: src/routes/posts/$postId/comments.tsx
commitChanges(addRoute("/posts/$postId/comments", { options: { loader: "() => fetchComments()" } }));
```

```tsx
// Before
export const Route = createFileRoute('/posts')({ component: Posts })
// After
export const Route = createFileRoute('/posts')({ component: Posts, pendingMs: 500 })
```
```ts
const [def] = findRouteDefinitions(root);
commitChanges(setRouteOption(def, "pendingMs", "500"));
```

### Route files as paths and text

For a codemod that writes routes where no router project is declared yet. These are pure.

| Piece | Gives |
| --- | --- |
| `routeSegment.formatLiteral`, `.formatParam`, `.formatSplat`, `.formatPathlessLayout`, `.formatGroup` | how a folder or file name spells each kind of segment: `robots[.]txt`, `$id`, `$`, `_auth`, `(marketing)`. Literal segments escape generator tokens such as `index`. Check for `{ kind: "unknown", name, why }` instead of a string before building a route: those spellings cannot reliably round-trip through the model's route IDs. |
| `routeFilePath(routesDir, folders, role, extension?)` | a folder's `index`, `route` or `splat` file |
| `routeIdOfFolders(folders, role?)` | the id `createFileRoute` takes for it |
| `fileRouteStatement(id, options)`, `rootRouteStatement(contextType, options)` | the `export const Route = ...` statement, from route options as code (`loader`, `component`, `pendingComponent`, `server`, ...) and notes |
| `ROUTES_DIR`, `ROOT_ROUTE_FILE`, `ROOT_ROUTE_ID` | `src/routes`, `__root.tsx`, `__root__` |

### Regenerating the route tree

`routeTree.gen.ts` is generated, so the model doesn't edit it. `generateRouteTrees(projects)`,
from `@codemod-models/tanstack-router-1/tree`, is a shell task that runs TanStack's own CLI
(`tsr generate`) in each project, after the steps that change routes. It comes from a separate
entry because the workflow body can't import the main one (it reads files, so it needs a step).

- The codemod must declare `capabilities: ["child_process"]`, and the machine needs Node and `npx`.
- A project that declares `@tanstack/router-cli` uses its own `tsr`. Otherwise `npx` downloads
  `@tanstack/router-cli@1` (change it with `{ cli }`).
- `tsr generate` reads only `tsr.config.json`, so for a project configured in its bundler config
  the task writes those options to a `tsr.config.json` for the run and removes it after.
- A dry run skips shell tasks, so the tree's change isn't in a dry run's diff.

## Limits

- Virtual file routes (`virtualRouteConfig`) throw. Code-based routes (`createRoute`) are read,
  but the edit helpers work on file routes only.
- `moveRoute` updates literal targets only; a `to` built at runtime (`` `/posts/${x}` ``) is left
  as it is.
- Param renames cover link `params` objects and destructured `useParams()`. Other reads of a
  renamed param (`params.postId` in a loader) are left as they are.
- Edits are made against the files as the step started, so call the edit helpers for one route
  before you change its files in the same step, or use a new step.

See [GAPS.md](GAPS.md) for the jssg gaps behind these.

## Development

```sh
CODEMOD_BINARY=/path/to/codemod npm test
npm run typecheck
```

Tests run each spec as a real workflow on the quickjs host with `codemod/testing`.

# @codemod-models/react-router-6

React Router 6 for jssg codemods: the route tree of data routers and declarative `<Routes>`, the
loaders, actions and components behind each route, every link that reaches it, every read of its
params, and edits that keep all of them in step.

Each file's app is the nearest package.json that declares `react-router-dom` (or `react-router`); the
factory checks that it declares 6 (lockfile first, else the range's lowest version) and throws
otherwise, naming the file and the declared range.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { reactRouter } from "@codemod-models/react-router-6";

// Rename `/users/:id` to `/people/:id` and every absolute link into it.
export default async function main() {
  await step("people", forEachFile({ include: "src/main.tsx" }, (file) => {
    const rr = reactRouter();
    const users = rr.routes(file.path).find((r) => r.fullPath === "/users/:id");
    if (users && rr.canRenameRoutePath(users, "/people/:id")) commitChanges(rr.renameRoutePath(users, "/people/:id"));
  }));
}
```

## Where routes come from

| Source | `route.source` | What is read |
| --- | --- | --- |
| `createBrowserRouter([...])`, `useRoutes([...])` and the other creators | `object` | `path`, `index`, `id`, `children` (arrays from other files too), `loader`, `action`, `element`, `Component`, `lazy` |
| `<Routes><Route>`, `createRoutesFromElements` | `jsx` | the same props, nested by JSX children |

Declarations the model sees but can't read (a computed path, a route array built by a call) are in
`appOf(node).skipped` with the reason; they are never guessed.

## API

`reactRouter({ checkVersion? })` returns the helpers below. Call it inside a step. Every helper that
reads an app throws when the file's package declares a major other than 6; `{ checkVersion: false }`
reads it as 6 anyway. Unknown options throw. Helpers that take `node` work on the app that node's file
belongs to (a path string works too).

Reuse one model instance for a read or edit-planning pass. It reads each app and its inbound links
on demand and shares the results across helpers. Create a fresh instance in each step or
`forEachFile` callback. Use a new step and model to read files changed by `commitChanges()`.

### Records

- **`Route`**: `{ node, id, path, fullPath, index, layout, source, file, parentId, params, pathNode, moduleNode, loaderNode, actionNode, componentNode, errorBoundaryNode }`. `id` is the object's or element's `id`, else `file:position`. `file` and `moduleNode` are the `lazy` module's.
- **`Link`**: `{ node, via, toNode, to, pattern, relative, routeId, routeNode, params }`. `via` is `Link`, `NavLink`, `Navigate`, `Form`, `fetcher.Form`, `navigate`, `redirect`, `redirectDocument`, `replace`, `submit`, `fetcher.load`, `fetcher.submit`, `generatePath`, `matchPath` or `useMatch`. `to` shows template substitutions as `${...}`; `params` holds what the URL puts in each param's place, as source text.
- **`ParamUse`**: `{ node, name, form, via, routeId }`, where `form` is `member` (`params.id`), `subscript` (`params["id"]`), `shorthand` (`{ id }`) or `key` (`{ id: userId }`), and `via` is `loader`, `action`, `component` or `useParams`.
- **`DataSource`**: `{ node, kind, routeId, functionNode }`.
- **`Version`**: `{ package, installed, dir }`.

### Read

| Helper | Returns |
| --- | --- |
| `routes(node)` | every route of the app, parents before children |
| `findRoutes(node)` | route objects and `<Route>`s declared in `node`'s subtree |
| `routeOf(node)` | the route `node` is, or whose loader, action, component or `lazy` module holds it |
| `routeById(node, id)`, `routeForUrl(node, url)` | one route; `routeForUrl` ranks matches as React Router does |
| `parentOf(route)`, `descendantsOf(route)`, `routeTree(node)` | the nesting |
| `isRouteModule(node)` | whether a root is a `lazy` route's module |
| `findLinks(node)` | navigations in `node`'s subtree, with the route each reaches |
| `linksTo(route)` | links anywhere in the app that reach `route` |
| `links(node)` | `Lookup` from a route's declaration to the links that reach it, for `crawl()` and `join()` |
| `findParamUses(route)` | reads of the route's params in its code and its descendants' |
| `dataSourceOf(node)` | the loader or action behind `useLoaderData()`, `useActionData()` or `useRouteLoaderData(id)` |
| `apiOf(node)` | the React Router export an identifier or tag refers to, through its import (aliases, namespaces, barrels) |
| `entryPointRules(node)` | `EntryPointRule`s for the exports React Router reads from `lazy` modules |
| `appOf(node)`, `versionOf(node)` | the app (directory, version, routes, skipped) |

### Edit

Each returns `CommitChange[]` for `commitChanges()` and commits nothing. Each throws, naming file
and line, when it can't do its job safely; `can<X>(...)` answers first.

| Helper | Changes |
| --- | --- |
| `renameRoutePath(route, "/people/:id")` | the path string (absolute child paths too), and every link, `redirect()`, `navigate()` and `generatePath()` pattern that pointed at the route or below |
| `renameParam(route, "id", "userId")` | the declaring pattern, `params.id` reads in the route and its descendants, `useParams<{ id }>()`, `generatePath()` params objects |
| `addRoute(node, { parent?, path?, index?, element? })` | a route object in the parent's `children`, or a `<Route>` inside the parent `<Route>` |
| `removeRoute(route, { deleteModule?, keepLinks? })` | the declaration and its descendants, and their `lazy` modules with `deleteModule` |
| `ensureApi(node, name, kind?)` | `ensureImport` from `react-router-dom` |

They refuse rather than guess: a relative link whose meaning a move would change, a new path that
drops a param a link fills or code reads, a path outside the parent's, a route that already exists,
a removed route that links still reach.

### Before and after

`renameRoutePath(route, "/people/:id")` on `{ path: "users/:id" }` under `/`:

```diff
- { path: "users/:id", element: <User />, loader: async ({ params }) => fetchUser(params.id) },
+ { path: "people/:id", element: <User />, loader: async ({ params }) => fetchUser(params.id) },
- <Navigate to="/users/1" />
+ <Navigate to="/people/1" />
- navigate("/users/2")
+ navigate("/people/2")
```

`renameParam(route, "teamId", "id")` on `<Route path="teams/:teamId">`:

```diff
- <Route path="teams/:teamId" element={<Team />} />
+ <Route path="teams/:id" element={<Team />} />
- const { teamId } = RR.useParams();
+ const { id: teamId } = RR.useParams();
```

`addRoute(root, { parent: rr.routes(root)[0], path: "contact", element: "<Contact />" })` under `<Route path="/">`:

```diff
  <Route path="about" element={<About />} />
+ <Route path="contact" element={<Contact />} />
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod node --test "tests/**/*.test.ts"
```

Specs run through the real engine (`runWorkflow` on the quickjs host) against small inline apps in
`tests/fixtures.ts`. See [GAPS.md](GAPS.md) for what jssg lacked and how the model works around it.

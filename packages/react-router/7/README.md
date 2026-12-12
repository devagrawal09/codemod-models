# @codemod-models/react-router-7

React Router 7 for jssg codemods: the route tree wherever an app declares it, the loaders, actions and
components behind each route, every link that reaches it, every read of its params, and edits that
keep all of them in step.

Covers framework mode (`app/routes.ts`, file routes through `flatRoutes()`), data routers and
declarative `<Routes>`. Each file's app is the nearest package.json that declares `react-router` (else
`react-router-dom`, whose 7 release re-exports `react-router`); the factory checks that it declares 7
(lockfile first, else the range's lowest version) and throws otherwise, naming the file and the
declared range. Imports from `react-router-dom` 7 read as React Router APIs, like `react-router`'s.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { reactRouter } from "@codemod-models/react-router-7";

// Rename every `:id` param to say what it identifies: /users/:id gets :userId.
export default async function main() {
  await step("descriptive params", forEachFile({ include: "**/package.json", exclude: "**/node_modules/**" }, (file) => {
    const rr = reactRouter();
    const changes = [];
    for (const route of rr.routes(file.path)) {
      const segments = (route.path ?? "").split("/");
      const at = segments.indexOf(":id");
      const noun = segments[at - 1];
      if (at < 0 || !noun || noun.startsWith(":")) continue;
      const name = `${noun.replace(/s$/, "")}Id`;
      if (rr.canRenameParam(route, "id", name)) changes.push(...rr.renameParam(route, "id", name));
    }
    commitChanges(changes);
  }));
}
```

The full version is [`examples/descriptive-params/workflow.ts`](examples/descriptive-params/workflow.ts),
and `tests/example.test.ts` runs it.

## Where routes come from

| Source | `route.source` | What is read |
| --- | --- | --- |
| `app/routes.ts` | `config` | `route()`, `index()`, `layout()`, `...prefix()`, `flatRoutes()`; `appDirectory` from `react-router.config.ts` |
| `app/routes/*` (`flatRoutes()`) | `fs` | dots nest, `$param`, `$` splat, `($optional)`, `_pathless`, `trailing_` un-nesting, `[escapes]`, `folder/route.tsx` |
| `app/root.tsx` | `root` | the root route every framework route nests in |
| `createBrowserRouter([...])`, `useRoutes([...])` and the other creators | `object` | `path`, `index`, `id`, `children` (arrays from other files too), `loader`, `action`, `element`, `Component`, `lazy` |
| `<Routes><Route>`, `createRoutesFromElements` | `jsx` | the same props, nested by JSX children |

Declarations the model sees but can't read (a computed path, a `routes.ts` spread it doesn't know) are
in `appOf(node).skipped` with the reason; they are never guessed.

## API

`reactRouter({ checkVersion? })` returns the helpers below. Call it inside a step. Every helper that
reads an app throws when the file's package declares a major other than 7; `{ checkVersion: false }`
reads it as 7 anyway. Unknown options throw. Helpers that take `node` work on the app that node's file
belongs to (a path string works too).

Reuse one model instance for a read or edit-planning pass. It reads each app and its inbound links
on demand and shares the results across helpers. Create a fresh instance in each step or
`forEachFile` callback. Use a new step and model to read files changed by `commitChanges()`.

### Records

- **`Route`**: `{ node, id, path, fullPath, index, layout, source, file, parentId, params, pathNode, moduleNode, loaderNode, actionNode, clientLoaderNode, clientActionNode, componentNode, errorBoundaryNode }`. `id` is React Router's (`routes/users.$id`, `root`, an object's `id`); routes without one get `file:position`.
- **`Link`**: `{ node, via, toNode, to, pattern, relative, routeId, routeNode, params }`. `via` is `Link`, `NavLink`, `Navigate`, `Form`, `fetcher.Form`, `navigate`, `redirect`, `redirectDocument`, `replace`, `submit`, `fetcher.load`, `fetcher.submit`, `href`, `generatePath`, `matchPath` or `useMatch`. `to` shows template substitutions as `${...}`; `params` holds what the URL puts in each param's place, as source text.
- **`ParamUse`**: `{ node, name, form, via, routeId }`, where `form` is `member` (`params.id`), `subscript` (`params["id"]`), `shorthand` (`{ id }`) or `key` (`{ id: userId }`).
- **`DataSource`**: `{ node, kind, routeId, functionNode }`.
- **`Version`**: `{ package, installed, dir }`: the package that decided it, its version, and its directory.

### Read

| Helper | Returns |
| --- | --- |
| `routes(node)` | every route of the app, parents before children |
| `findRoutes(node)` | routes declared in `node`'s subtree |
| `routeOf(node)` | the route `node` is, or whose module, loader, action or component holds it |
| `routeById(node, id)`, `routeForUrl(node, url)` | one route; `routeForUrl` ranks matches as React Router does |
| `parentOf(route)`, `descendantsOf(route)`, `routeTree(node)` | the nesting |
| `isRouteModule(node)` | whether a root is a framework or file route's module |
| `findLinks(node)` | navigations in `node`'s subtree, with the route each reaches |
| `linksTo(route)` | links anywhere in the app that reach `route` |
| `links(node)` | `Lookup` from a route's declaration to the links that reach it, for `crawl()` and `join()` |
| `findParamUses(route)` | reads of the route's params in its code and its descendants' |
| `dataSourceOf(node)` | the loader or action behind `useLoaderData()`, `useActionData()`, `useRouteLoaderData(id)` or a `loaderData` prop |
| `apiOf(node)` | the React Router export an identifier or tag refers to, through its import (aliases, namespaces, barrels) |
| `entryPointRules(node)` | `EntryPointRule`s for route module exports, for `entryPoints()` |
| `appOf(node)`, `versionOf(node)` | the app (directory, version, app directory, routes, skipped) |

### Edit

Each returns `CommitChange[]` for `commitChanges()` and commits nothing. Each throws, naming file
and line, when it can't do its job safely; `can<X>(...)` answers first.

| Helper | Changes |
| --- | --- |
| `renameRoutePath(route, "/members")` | the path string, or the file names of a file route and its descendants (folders move whole); every link, `redirect()`, `href()` pattern, `useRouteLoaderData()` id and relative import that pointed at them; a moved module's `./+types/...` import |
| `renameParam(route, "id", "userId")` | the declaring pattern (or `$id` in file names), `params.id` reads in the route and its descendants, `useParams<{ id }>()`, `href()`/`generatePath()` params objects |
| `addRoute(node, { parent?, path?, index?, file?, moduleText?, element? })` | a `route()`/`index()` call (importing it), a new file route, a route object, or a `<Route>`, wherever the app declares routes; a new module when needed |
| `removeRoute(route, { deleteModule?, keepLinks? })` | the declaration and its descendants, or their files |
| `ensureApi(node, name, kind?)` | `ensureImport` from the module that exports the kind: `react-router` (`components`, `server`), `@react-router/dev/routes` (`config`), `@react-router/fs-routes` (`fsRoutes`) |

They refuse rather than guess: a relative link whose meaning a move would change, a new path that
drops a param a link fills or code reads, a path outside the parent's, a route that already exists,
a removed route that links still reach.

### Before and after

`renameParam(routeById(root, "routes/user"), "id", "userId")`:

```diff
  // app/routes.ts
- route(":id", "routes/user.tsx"),
+ route(":userId", "routes/user.tsx"),

  // app/routes/user.tsx
- return { id: params.id };
+ return { id: params.userId };
- const { id } = useParams<{ id: string }>();
+ const { userId: id } = useParams<{ userId: string }>();

  // app/routes/home.tsx
- <a href={href("/users/:id", { id })}>
+ <a href={href("/users/:userId", { userId: id })}>
```

`renameRoutePath(routeById(root, "routes/users"), "/members")` with file routes:

```diff
- app/routes/users.tsx
+ app/routes/members.tsx

  // app/routes/members.tsx
- import type { Route } from "./+types/users";
+ import type { Route } from "./+types/members";
```

`addRoute(root, { parent: routeById(root, "routes/users"), path: "new" })`:

```diff
  route("users", "routes/users.tsx", [
    route(":id", "routes/user.tsx"),
+   route("new", "routes/users.new.tsx"),
  ]),
+ // app/routes/users.new.tsx (created)
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod node --test "tests/**/*.test.ts"
```

Specs run through the real engine (`runWorkflow` on the quickjs host) against small inline apps in
`tests/fixtures.ts`. See [GAPS.md](GAPS.md) for what jssg lacked and how the model works around it.

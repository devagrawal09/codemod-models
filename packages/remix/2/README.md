# @codemod-models/remix-2

Remix 2 for jssg codemods: the file route tree under `app/routes`, the loaders, actions and
components of each route module, every link that reaches it, every read of its params, and edits that
keep all of them in step.

Each file's app is the nearest package.json that declares `@remix-run/react`; the factory checks that
it declares 2 (lockfile first, else the range's lowest version) and throws otherwise, naming the file
and the declared range.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { remix } from "@codemod-models/remix-2";

// Move /users and everything under it to /members: files, links and route ids follow.
export default async function main() {
  await step("members", forEachFile({ include: "app/root.tsx" }, (file) => {
    const app = remix();
    const users = app.routeById(file.path, "routes/users");
    if (users && app.canRenameRoutePath(users, "/members")) commitChanges(app.renameRoutePath(users, "/members"));
  }));
}
```

## Where routes come from

| Source | `route.source` | What is read |
| --- | --- | --- |
| `app/root.tsx` | `root` | the root route every file route nests in; `appDirectory` from `vite.config.*` or `remix.config.js` |
| `app/routes/*` | `fs` | dots nest, `$param`, `$` splat, `($optional)`, `_pathless`, `trailing_` un-nesting, `[escapes]`, `folder/route.tsx` |

`remix.config.js` `routes(defineRoutes)` is not read (see [GAPS.md](GAPS.md)).

## API

`remix({ checkVersion? })` returns the helpers below. Call it inside a step. Every helper that reads an
app throws when the file's package declares a major other than 2; `{ checkVersion: false }` reads it
as Remix 2 anyway. Unknown options throw. Helpers that take `node` work on the app that node's file
belongs to (a path string works too).

Reuse one model instance for a read or edit-planning pass. It reads each app and its inbound links
on demand and shares the results across helpers. Create a fresh instance in each step or
`forEachFile` callback. Use a new step and model to read files changed by `commitChanges()`.

### Records

- **`Route`**: `{ node, id, path, fullPath, index, layout, source, file, parentId, params, moduleNode, loaderNode, actionNode, clientLoaderNode, clientActionNode, componentNode, errorBoundaryNode }`. `node` and `moduleNode` are the module's root; `id` is Remix's (`routes/users.$id`, `root`).
- **`Link`**: `{ node, via, toNode, to, pattern, relative, routeId, routeNode, params }`. `via` is `Link`, `NavLink`, `Navigate`, `Form`, `fetcher.Form`, `navigate`, `redirect`, `redirectDocument`, `replace`, `submit`, `fetcher.load`, `fetcher.submit`, `generatePath`, `matchPath` or `useMatch`.
- **`ParamUse`**: `{ node, name, form, via, routeId }`, where `form` is `member`, `subscript`, `shorthand` or `key`, and `via` is `loader`, `action`, `clientLoader`, `clientAction`, `component` or `useParams`.
- **`DataSource`**: `{ node, kind, routeId, functionNode }` (the client loader or action when only it exists).
- **`Version`**: `{ package, installed, dir }`.

### Read

| Helper | Returns |
| --- | --- |
| `routes(node)` | every route of the app, parents before children |
| `findRoutes(node)` | the route whose module `node` is |
| `routeOf(node)` | the route whose module holds `node` |
| `routeById(node, id)`, `routeForUrl(node, url)` | one route; `routeForUrl` ranks matches as Remix does |
| `parentOf(route)`, `descendantsOf(route)`, `routeTree(node)` | the nesting |
| `isRouteModule(node)` | whether a root is a route's module |
| `findLinks(node)` | navigations in `node`'s subtree, with the route each reaches |
| `linksTo(route)` | links anywhere in the app that reach `route` |
| `links(node)` | `Lookup` from a route's module to the links that reach it, for `crawl()` and `join()` |
| `findParamUses(route)` | reads of the route's params in its code and its descendants' |
| `dataSourceOf(node)` | the loader or action behind `useLoaderData()`, `useActionData()` or `useRouteLoaderData(id)` |
| `apiOf(node)` | the Remix export an identifier or tag refers to, through its import (aliases, namespaces, barrels) |
| `entryPointRules(node)` | `EntryPointRule`s for route module exports, for `entryPoints()` |
| `appOf(node)`, `versionOf(node)` | the app (directory, version, app directory, routes, skipped) |

### Edit

Each returns `CommitChange[]` for `commitChanges()` and commits nothing. Each throws, naming file
and line, when it can't do its job safely; `can<X>(...)` answers first.

| Helper | Changes |
| --- | --- |
| `renameRoutePath(route, "/members")` | the file names of the route and its descendants (folders move whole); every link, `redirect()`, pattern, `useRouteLoaderData()` id and relative import that pointed at them |
| `renameParam(route, "id", "userId")` | `$id` in the declaring file name and its descendants', `params.id` reads, `useParams<{ id }>()`, `generatePath()` params objects |
| `addRoute(node, { parent?, path?, index?, file?, moduleText? })` | a new module under `app/routes`, named for its path under the parent |
| `removeRoute(route, { keepLinks? })` | the route's and its descendants' files |
| `ensureApi(node, name, kind?)` | `ensureImport` from `@remix-run/react` (`components`) or `@remix-run/node` (`server`) |

### Before and after

`renameRoutePath(routeById(root, "routes/users"), "/members")`:

```diff
- app/routes/users.tsx
- app/routes/users.$id.tsx
- app/routes/users.$id.edit/route.tsx
+ app/routes/members.tsx
+ app/routes/members.$id.tsx
+ app/routes/members.$id.edit/route.tsx

  // app/routes/_index.tsx
- <Link to="/users/3/edit">Edit</Link>
+ <Link to="/members/3/edit">Edit</Link>

  // app/routes/members.$id.tsx
- useRouteLoaderData("routes/users.$id");
+ useRouteLoaderData("routes/members.$id");
```

`renameParam(routeById(root, "routes/users.$id.edit"), "id", "userId")`:

```diff
- app/routes/users.$id.tsx
- app/routes/users.$id.edit/route.tsx
+ app/routes/users.$userId.tsx
+ app/routes/users.$userId.edit/route.tsx
- return helper(params.id);
+ return helper(params.userId);
```

`addRoute(root, { parent: routeById(root, "routes/users.$id"), path: "settings" })`:

```diff
+ // app/routes/users.$id.settings.tsx (created)
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod node --test "tests/**/*.test.ts"
```

Specs run through the real engine (`runWorkflow` on the quickjs host) against small inline apps in
`tests/fixtures.ts`. See [GAPS.md](GAPS.md) for what jssg lacked and how the model works around it.

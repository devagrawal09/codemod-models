# @codemod-models/solid-router-2

A Solid Router model for jssg codemods, for `@solidjs/router` 2.x: find
`createRouter` routers, route config objects, links, navigation, param reads
and queries. It knows this API and nothing else, and uses only public jssg
APIs.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solidRouter } from "@codemod-models/solid-router-2";

export default async function workflow() {
  const paths = await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    const { findRoutes, fullPathsOf } = solidRouter();
    return findRoutes(root).map(fullPathsOf); // [["/users"], ["/users/:id"]]
  }));
}
```

## How it recognizes Solid Router

Only through imports from `@solidjs/router` (named, aliased or namespace), or
from a workspace file that re-exports them. A local `createRouter` or
`useParams` is not the router's.

## Versions

Every helper checks the file of the node it gets: the nearest `package.json`
that declares `@solidjs/router` must be on 2.x (the lockfile's installed
version when the range still accepts it, else the range's minimum). Otherwise
it throws, naming the file and the declared range, and so it does for a file
with no declaration.

- `supports(node)` says whether the file is on 2.x, without throwing.
- `solidRouter({ checkVersion: false })` skips the check.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findRouters(node)` | `createRouter()` calls, with `options` (config properties by key), `configNode` and `routesNode` (resolved through a `const`). |
| `findRoutes(node)` | Route config objects, found through routers, `defineRoutes`, `defineRoute`, and arrays passed as `routes` or `children`, across files. Each has `pathNode`, `paths`, `componentNode`, `preloadNode`, `childNodes`, `parentNode`. |
| `routeOf(node)` | The route config object `node` is or sits in. |
| `fullPathsOf(route)` | Paths joined with every parent (`["/users/:id"]`); `null` when a path isn't a string literal. |
| `findLinks(node)` | `<a href>`s, with `hrefNode` and `attributes`. |
| `findNavigations(node)` | Calls of `useNavigate()`'s function, with `toNode` and `optionsNode`. |
| `findParamReads(node)` | `useParams()` reads: members, `["key"]` and destructuring, with `name`. |
| `findQueries(node)` | `query()` calls, with their `key`. |
| `findApiCalls`, `findApiElements`, `findApiUses`, `apiOf`, `isApi`, `propsOf` | Any router export by name; an object literal's properties. |

Before and after, for `findRoutes` + `fullPathsOf`:

```tsx
// in
export const Router = createRouter({
  routes: [{ path: "/users", component: Users, children: [{ path: "/:id", component: User }] }],
});
// out
[["/users"], ["/users/:id"]]
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.

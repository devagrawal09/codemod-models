# @codemod-models/solid-router-1

A Solid Router model for jssg codemods, for the component API of
`@solidjs/router` 0.10 to 1.x: find routers, routes, links, navigation, param
reads and queries. It knows this API and nothing else, and uses only public
jssg APIs.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solidRouter } from "@codemod-models/solid-router-1";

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
from a workspace file that re-exports them. A local `Route` or `A` is not the
router's.

## Versions

Every helper checks the file of the node it gets: the nearest `package.json`
that declares `@solidjs/router` must be on 0.10 to 1.x (the lockfile's
installed version when the range still accepts it, else the range's minimum).
Otherwise it throws, naming the file and the declared range, and so it does
for a file with no declaration and for versions before 0.10 (the `<Routes>`
API).

- `supports(node)` says whether the file is on this API, without throwing.
- `solidRouter({ checkVersion: false })` skips the check.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findRouters(node)` | `<Router>`, `<HashRouter>`, `<MemoryRouter>`, `<StaticRouter>` elements (not `createRouter`, the integration factory). Each has `api`, `options` (attributes by name), `rootNode`, `routesNode` (a `{routes}` child), `routeElementNodes`. |
| `findRoutes(node)` | `<Route>` elements and route config objects (passed as `<Router>{routes}</Router>` or as `children`, across files). Each has `form`, `pathNode`, `paths`, `componentNode`, `preloadNode` (`preload` or `load`), `childNodes`, `parentNode`. |
| `routeOf(node)` | The route a `<Route>` or config object is. |
| `fullPathsOf(route)` | Paths joined with every parent (`["/users/:id"]`); `null` when a path isn't a string literal. |
| `findLinks(node)` | `<A>`s, with `hrefNode` and `attributes`. |
| `findNavigations(node)` | Calls of `useNavigate()`'s function (`kind: "call"`) and `<Navigate>`s (`kind: "element"`), with `toNode` and `optionsNode`. |
| `findParamReads(node)` | `useParams()` reads: members, `["key"]` and destructuring, with `name`. |
| `findQueries(node)` | `query()` and `cache()` calls, with `api` and their `key`. |
| `findApiCalls`, `findApiElements`, `findApiUses`, `apiOf`, `isApi`, `propsOf` | Any router export by name; an object literal's properties. |

Before and after, for `findRoutes` + `fullPathsOf`:

```tsx
// in
<Router root={App}>
  <Route path="/users" component={Users}>
    <Route path="/:id" component={User} />
  </Route>
</Router>
// out
[["/users"], ["/users/:id"]]
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.

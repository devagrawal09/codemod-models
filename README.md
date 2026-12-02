# @jssg-models/solid-router

A Solid Router model for jssg codemods: find routers, routes, links,
navigation, param reads and queries, and rewrite router 1.x code into 2.x. It
knows Solid Router and nothing else, and uses only public jssg APIs.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solidRouter } from "@jssg-models/solid-router";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    const m = solidRouter();
    commitChanges([
      ...m.migrateImports(root),
      ...m.findRouters(root).filter(m.canMigrateRouter).flatMap(m.migrateRouter),
      ...m.findLinks(root).filter(m.canMigrateLink).flatMap(m.migrateLink),
      ...m.findNavigations(root).filter(m.canMigrateNavigate).flatMap(m.migrateNavigate),
    ]);
  }));
}
```

## How it recognizes Solid Router

Only through imports from `@solidjs/router` (named, aliased or namespace), or
from a workspace file that re-exports them. A local `Route` or `A` is not the
router's.

## Versions

`solidRouter()` reads the API from the nearest `package.json` that declares
`@solidjs/router`, per file, using the installed version when there is one,
else the range's minimum:

| `@solidjs/router` | API |
| --- | --- |
| 0.10 to 1.x | 1: `<Router>`, `<Route>`, `<A>`, `<Navigate>` |
| 2.x | 2: `createRouter({ routes })`, plain `<a href>` |

Before 0.10 (the `<Routes>` API) it throws. Pass `solidRouter({ version: 1 })`
to skip detection.

## Read helpers (1.x and 2.x)

| Helper | Gives |
| --- | --- |
| `findRouters(node)` | 1.x `<Router>`, `<HashRouter>`, `<MemoryRouter>`, `<StaticRouter>`; 2.x `createRouter()` calls (not 1.x's integration factory of that name). Each has `options`, `rootNode`, `routesNode`, `routeElementNodes`. |
| `findRoutes(node)` | `<Route>` elements and route config objects, found through routers, `defineRoutes`, `defineRoute` and arrays passed as routes, across files. Each has `pathNode`, `paths`, `componentNode`, `preloadNode`, `childNodes`, `parentNode`. |
| `routeOf(node)` | The route a `<Route>` or config object is. |
| `fullPathsOf(route)` | Paths joined with every parent (`["/users/:id"]`); `null` when a path isn't a string literal. |
| `findLinks(node)` | 1.x `<A>`s, 2.x `<a href>`s, with `hrefNode`. |
| `findNavigations(node)` | Calls of `useNavigate()`'s function, and 1.x `<Navigate>`s, with `toNode` and `optionsNode`. |
| `findParamReads(node)` | `useParams()` reads: members, `["key"]` and destructuring, with `name`. |
| `findQueries(node)` | `query()` and 1.x `cache()` calls, with their `key`. |
| `findApiCalls`, `findApiElements`, `findApiUses`, `apiOf`, `isApi` | Any router export by name. |
| `majorOf(node)` | 1 or 2 for that file. |

## Migrating 1.x to 2.x

Each helper returns changes for `commitChanges()` and never commits. It throws,
naming the file and line, when a rewrite can't be done safely; `canMigrate*`
says so first, so a codemod can migrate what it can and leave the rest.

| Helper | Does | Leaves for a person |
| --- | --- | --- |
| `migrateImports(root)` | Drops imports every use of which migrates, renames `cache` → `query`, `action` → `formAction`, `useCurrentMatches` → `useRouteMatches`, moves `redirect`, `reload`, `json` (as `respond`) to `@solidjs/web`, and adds what the other helpers use. Run it with them. | Throws on `useSubmission`, `createAsyncStore`, `createMemoryHistory` and 1.x `createRouter`: 2.x has no mechanical replacement. |
| `migrateRouter(router)` | Moves `<Router>` and its `<Route>`s to a module-level `createRouter({ routes })`; `root` becomes a render prop, `base`, `rootPreload` and `preload={false}` become options, `HashRouter` and `MemoryRouter` pass `hashHistory()` and `memoryHistory()`. | Routes using names declared inside a function (they can't move to module scope), spread props, unknown props. |
| `migrateLink(link)` | `<A>` → `<a>`, `noScroll` → `noscroll`, object `state` → `JSON.stringify(...)`. | `activeClass`, `inactiveClass` and `end`: styling moves to CSS on `[data-active]` or `[aria-current="page"]`. |
| `migrateNavigate(navigation)` | A returned `<Navigate href>` → `useNavigate()(href, { replace: true })` during setup. | A `<Navigate>` inside other JSX, or with a function `href`. |
| `migrateCreateAsync(call)` | `createAsync(fn)` → `createMemo(fn)`. | Calls with options (`initialValue`, `deferStream`). |

1.x `<A>`s get `active` and `inactive` classes by default; 2.x `<a>`s don't. A
stylesheet that targets `.active` needs a person.

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.

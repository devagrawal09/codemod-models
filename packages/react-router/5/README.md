# @codemod-models/react-router-5

React Router 5 for jssg codemods: every `<Switch>`, `<Route>` and `<Redirect>` of an app, how each
route renders (`component`, `render`, children), whether a route component can read the route props
v5 passes it, `useHistory()` and what code does with the history object, every link and the routes
its URL renders, and edits that keep paths and links in step.

Each file's app is the nearest package.json that declares `react-router-dom` (or `react-router`); the
factory checks that it declares 5 (lockfile first, else the range's lowest version) and throws
otherwise, naming the file and the declared range.

```ts
import { step } from "codemod/workflow";
import { reactRouter } from "@codemod-models/react-router-5";

// Every route no link reaches.
export default async function main() {
  return step("dead routes", () => {
    const rr = reactRouter();
    return rr.routes("package.json").filter((r) => r.path && rr.linksTo(r).length === 0).map((r) => r.path);
  });
}
```

## API

`reactRouter({ checkVersion? })` returns the helpers below. Call it inside a step. Every helper that
reads an app throws when the file's package declares a major other than 5; `{ checkVersion: false }`
reads it as 5 anyway. Helpers that take `node` work on the app that node's file belongs to (a path
string works too). The `find*` helpers read `node`'s own tree, so edits made from what they return
apply to it; `routes`, `redirects`, `switches` and `links` read every file of the app. JavaScript is
read as TSX.

### Records

- **`Route`**: `{ node, id, file, path, paths, pathNode, dynamicPath, exact, strict, sensitive, params, render, componentNode, renderNode, childNodes, otherProps, spread, keyNode, switchId, parentId }`. `render` is `component`, `render`, `children`, `children-function` or `none`. `exact`, `strict` and `sensitive` are null when the prop isn't a boolean literal. `paths` holds `path={["/a", "/b"]}`.
- **`Redirect`**: `{ node, id, file, from, fromNode, to, toNode, push, exact, strict, otherProps, spread, keyNode, switchId, parentId }`.
- **`Switch`**: `{ node, id, file, entries, others, comments, props, parentId }`. `entries` are its `<Route>` and `<Redirect>` children in order; `others` anything else it holds.
- **`RouteComponent`**: `{ node, name, source, declarationNode, shape, paramCount, usesArguments, takesRouteProps }`. `source` is `local`, `import` or `unknown`; `takesRouteProps` is null when the model can't see the declaration.
- **`HistoryBinding`**: `{ callNode, calleeNode, nameNode, declaration, typed, scopeNode, uses }`, each use `{ node, method, callNode, args, optional, inEventHandler, inScope }`.
- **`Link`**: `{ node, via, toNode, to, relative, routeIds }`. `via` is `Link`, `NavLink`, `Redirect`, `history.push` or `history.replace`.
- **`Import`**, **`OpaqueBinding`**, **`ApiUse`**, **`Version`**.

### Read

| Helper | Returns |
| --- | --- |
| `findApps()` | the packages on React Router 5 |
| `routes(node)`, `redirects(node)`, `switches(node)` | every one in the app |
| `findRoutes(node)`, `findRedirects(node)`, `findSwitches(node)` | the ones in `node`'s subtree |
| `routeOf(node)`, `routeById(node, id)`, `parentOf(route)` | one route |
| `routesForUrl(node, url)` | the routes a URL renders: path matches, first match in its `<Switch>`, parent renders |
| `componentOf(route)`, `propsParamOf(component)` | what `component={X}` names and whether it can read `match`, `location`, `history` |
| `findHistory(node)` | `useHistory()` calls and each read of the result |
| `findLinks(node)`, `links(node)`, `linksTo(route)` | navigations and the routes they render |
| `findImports(node)`, `findOpaqueBindings(node)`, `findApiUses(node)`, `apiOf(node)` | React Router bindings, through imports (aliases, namespaces, barrels); a local that shadows an import isn't React Router's |
| `appOf(node)`, `versionOf(node)` | the app (directory, version, routes, skipped) |

Path helpers are exported as functions: `patternParams`, `pathFeatures`, `isSimplePath`, `matchesUrl`,
`patternsOverlap`. They match the subset of path-to-regexp 1.x the model knows: static segments and
`:params`. Optional params, wildcards and regexps answer null rather than guess.

### Edit

Each returns `CommitChange[]` for `commitChanges()` and commits nothing; each throws, naming file and
line, when it can't do its job safely, and `can<X>(...)` answers first.

| Helper | Changes |
| --- | --- |
| `renameRoutePath(route, "/people/:id")` | the path, and every link whose URL names the route, keeping the values links put in its params |
| `removeRoute(route, { keepLinks? })` | the `<Route>` element; refuses while a link names it |
| `ensureApi(node, name)` | `ensureImport` from `react-router-dom` |

`renameRoutePath(route, "/company")` on `<Route path="/about">`:

```diff
- <Route path="/about" component={About} />
+ <Route path="/company" component={About} />
- <Redirect exact from="/old" to="/about" />
+ <Redirect exact from="/old" to="/company" />
- <Link to="/about">About</Link>
+ <Link to="/company">About</Link>
```

It refuses a new path with other params, and a non-exact route a link reaches below (`/users` while
`/users/7/edit` is linked), since v5 nests by absolute paths and the routes below need renaming too.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod node --test "tests/**/*.test.ts"
```

Specs run through the real engine (`runWorkflow` on the quickjs host) against the small app in
`tests/fixtures.ts`. See [GAPS.md](GAPS.md) for what the model doesn't read.

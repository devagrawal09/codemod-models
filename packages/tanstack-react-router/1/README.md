# @codemod-models/tanstack-react-router-1

TanStack Router for React, as a JSSG model: the [core Router model](../../tanstack-router/1) on
`@tanstack/react-router` projects, plus React's side of the router. It builds on the core model
and on [`@codemod-models/react-19`](../../react/19), which reads the components routes render.

```ts
import { commitChanges, step } from "codemod/workflow";
import { tanstackReactRouter } from "@codemod-models/tanstack-react-router-1";
import { generateRouteTrees } from "@codemod-models/tanstack-router-1/tree";

export default async function main({ params }) {
  const projects = await step("Move the route", () => {
    const router = tanstackReactRouter({ project: params.project });
    commitChanges(router.moveRoute(params.from, params.to));
    return router.projects;
  });
  await step("Regenerate route trees", generateRouteTrees(projects));
}
```

That is [`examples/rename-route`](examples/rename-route): it moves a route's files, the id in each
`createFileRoute()`, and every literal `<Link to>`, `navigate()`, `redirect()`,
`useSearch({ from })` and `getRouteApi()` id that named it.

## What it adds to the core

`tanstackReactRouter(options?)` takes the core's options without `adapters`, and returns
everything the core does (projects, file routes, route definitions, loaders, `beforeLoad`, search
validators, `addRoute`, `moveRoute`, `removeRoute`, `setRouteOption`, path helpers) plus:

| Member | What it gives |
| --- | --- |
| `adapter`, `packageName` | `ADAPTER`, the adapter the core was given, and `@tanstack/react-router`. |
| `findNavigations(node)` | `<Link>`, `<Navigate>`, `createLink()` components, `useNavigate()` results, `router.navigate()`, `redirect()` and `linkOptions()`: `{ node, kind, to, toNode, from, fromNode, paramsNode, searchNode, hashNode }`. |
| `findRouteReads(node, hooks?)` | Hook reads of route data, `useX({ from })`, `Route.useX()` and `getRouteApi(id).useX()`: `{ node, hook, routeId, routeNode, selectNode, strict }`. |
| `findSearchReads(node)`, `findParamReads(node)` | `findRouteReads` for `useSearch` and `useParams`. |
| `routeComponents(definition)` | The components a route renders, by option (`component`, `pendingComponent`, `errorComponent`, `notFoundComponent`), each as the React model's `Component` (name, `memo`/`forwardRef` wrappers, props), or null for a value it can't find. |
| `importStatement(names)` | `import { Link, useNavigate } from "@tanstack/react-router";`, names sorted. |

Router APIs are recognized through their import binding only: aliases, namespace imports and
re-exports through workspace barrels count; a local function named `Link` does not.

`@codemod-models/tanstack-react-router-1/adapter` exports the data alone (`PACKAGE`,
`ADAPTER`, `ROUTE_HOOKS`, `COMPONENT_OPTIONS`). It imports no `codemod/*` module, so a
workflow can use it outside steps.

## Development

```sh
npm test         # specs run through the codemod CLI
npm run typecheck
```

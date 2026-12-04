# @codemod-models/tanstack-solid-router-1

TanStack Router for Solid, as a JSSG model: the [core Router model](../../tanstack-router/1) on
`@tanstack/solid-router` projects, plus Solid's side of the router. It builds on the core model
and on [`@codemod-models/solid-1`](../../solid/1), which reads the components routes render.

```ts
const router = tanstackSolidRouter();
for (const read of router.findParamReads(root)) {
  read.routeId; // "/posts/$postId"
  read.accessorCalls; // params() in params().postId
}
```

## What it adds to the core

`tanstackSolidRouter(options?)` takes the core's options without `adapters`, and returns
everything the core does (projects, file routes, route definitions, loaders, `beforeLoad`, search
validators, `addRoute`, `moveRoute`, `removeRoute`, `setRouteOption`, path helpers) plus:

| Member | What it gives |
| --- | --- |
| `adapter`, `packageName` | `ADAPTER`, the adapter the core was given, and `@tanstack/solid-router`. |
| `findNavigations(node)` | `<Link>`, `<Navigate>`, `createLink()` components, `useNavigate()` results, `router.navigate()`, `redirect()` and `linkOptions()`. |
| `findRouteReads(node, hooks?)` | Hook reads of route data, as in the React adapter, each with `accessorCalls`: Solid's hooks return accessors, so `const params = useParams()` is read as `params()`. |
| `findSearchReads(node)`, `findParamReads(node)` | `findRouteReads` for `useSearch` and `useParams`. |
| `routeComponents(definition)` | The components a route renders, by option, each as the Solid model's `Component`, or null for a value it can't find. |
| `importStatement(names)` | `import { Link, useNavigate } from "@tanstack/solid-router";`, names sorted. |

`@codemod-models/tanstack-solid-router-1/adapter` exports the data alone (`PACKAGE`,
`ADAPTER`, `ROUTE_HOOKS`, `COMPONENT_OPTIONS`).

It is deliberately small: what a workflow needs to read and move routes in a Solid app. It
doesn't model `@solidjs/router` (that is [`@codemod-models/solid-router-1`](../../solid-router/1),
another router).

## Development

```sh
npm test         # specs run through the codemod CLI
npm run typecheck
```

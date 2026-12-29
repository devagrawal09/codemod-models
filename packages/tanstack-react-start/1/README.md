# @codemod-models/tanstack-react-start-1

TanStack Start for React, as a JSSG model: the [core Start model](../../tanstack-start/1) on
`@tanstack/react-start` apps (and apps still on its first name, `@tanstack/start`), with the
[React router model](../../tanstack-react-router/1) for their routes.

## A codemod that uses it

[`examples/upgrade-start`](examples/upgrade-start) runs after an app's Start version has been
bumped to 1.132 or later, and moves its code to the APIs that version takes:

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { tanstackReactStart } from "@codemod-models/tanstack-react-start-1";
import { generateRouteTrees } from "@codemod-models/tanstack-start-1/tree";

export default async function main() {
  await step("Move server APIs", forEachFile({ containing: "@tanstack/" }, (file) => {
    const start = tanstackReactStart();
    const root = parse(file).root();
    if (start.projectOf(root)?.era !== "v1") return;
    commitChanges([
      ...start.findServerRoutes(root).flatMap((route) => start.migrateServerRoute(route)),
      ...[...start.findServerFns(root), ...start.findMiddlewares(root)].flatMap((fn) => start.migrateValidator(fn)),
    ]);
  }));
  const projects = await step("Find Start apps", () => tanstackReactStart().projects);
  await step("Regenerate route trees", generateRouteTrees(projects));
}
```

Before:

```ts
// src/routes/api/hello.ts
import { createServerFileRoute } from '@tanstack/react-start/server'

export const ServerRoute = createServerFileRoute('/api/hello').methods({
  GET: async () => new Response('hello'),
})

// src/greet.ts
export const greet = createServerFn().inputValidator((name: string) => name).handler(...)
```

After (on 1.171, where `.validator()` is back):

```ts
// src/routes/api/hello.ts
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/hello')({
  server: {
    handlers: {
      GET: async () => new Response('hello'),
    },
  },
})

// src/greet.ts
export const greet = createServerFn().validator((name: string) => name).handler(...)
```

When the file already has a `Route` for the same id, the handlers become its `server` option and
the `ServerRoute` goes. Then `routeTree.gen.ts` is regenerated with Start's footer.

## What it adds to the core

`tanstackReactStart(options?)` takes the core's options without `adapters`, and returns
everything the core does (apps, eras, server functions, middleware, server routes, the edits that
move them across Start's API changes, `nitroServer`) plus:

| Member | What it gives |
| --- | --- |
| `adapter`, `packageName` | `ADAPTER`, the adapter the core was given, and `@tanstack/react-start`. |
| `modules` | Start's entries for React: `start`, `server`, `rsc`, `serverEntry`, `serverOnly`, `clientOnly`, `vitePlugin`. |
| `router(opts?)` | The React router model with the app's router options: routes, links, route reads, route components, `addRoute`/`moveRoute`. |
| `apisFor(version)` | The API names for an exact 1.x version of `@tanstack/react-start`. |
| `vitePlugins({ rsc? })` | The imports and plugin calls vite.config needs: Start's plugin, and with `rsc` Start's `rsc: { enabled: true }` and `@vitejs/plugin-rsc` after it. |

`@codemod-models/tanstack-react-start-1/adapter` exports the data alone (`PACKAGE`, `MODULES`,
`ADAPTER`). It imports no `codemod/*` module, so a workflow can use it outside steps.

## Development

```sh
npm test         # specs run through the codemod CLI
npm run typecheck
```

# @codemod-models/tanstack-solid-start-1

TanStack Start for Solid, as a JSSG model: the [core Start model](../../tanstack-start/1) on
`@tanstack/solid-start` apps, with the [Solid router model](../../tanstack-solid-router/1) for
their routes.

```ts
const start = tanstackSolidStart();
start.findServerFns(root); // createServerFn() chains imported from @tanstack/solid-start
start.router().findNavigations(root); // <Link>, navigate(), redirect() from @tanstack/solid-router
```

## What it adds to the core

`tanstackSolidStart(options?)` takes the core's options without `adapters`, and returns
everything the core does (apps, eras, server functions, middleware, server routes, the edits that
move them across Start's API changes, `nitroServer`) plus:

| Member | What it gives |
| --- | --- |
| `adapter`, `packageName` | `ADAPTER`, the adapter the core was given, and `@tanstack/solid-start`. |
| `modules` | Start's entries for Solid: `start`, `server`, `serverEntry`, `vitePlugin`. |
| `router(opts?)` | The Solid router model with the app's router options. |
| `apisFor(version)` | The API names for an exact 1.x version of `@tanstack/solid-start`. |
| `vitePlugins()` | The imports and plugin calls vite.config needs: Start's plugin, then `vite-plugin-solid` with `ssr: true`. |

`@codemod-models/tanstack-solid-start-1/adapter` exports the data alone (`PACKAGE`, `MODULES`,
`ADAPTER`).

It is deliberately small: enough to read and edit a Solid Start app's server code and routes.

## Development

```sh
npm test         # specs run through the codemod CLI
npm run typecheck
```

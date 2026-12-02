# jssg gaps the model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead. The Solid models' GAPS.md has the gaps
all models share (no custom crawlable lookup, no reference kind, no helper for
a file's declared major).

## Lookups

- **`symbols().definition` stops at imports of types.** For
  `import type { AppType } from "./server"`, the definition of `AppType` is the
  import specifier. The model follows it itself with `symbols().imports` and
  the target module's exports (re-exports too). A definition that follows type
  imports, as it does for values, would remove that code.
- **Apps passed to functions.** Routes registered in `register(app)` are found
  when the parameter is typed `Hono`. An untyped parameter needs walking the
  callers (`callGraph().callers`) for every function the app is passed to, which
  the model doesn't do yet; the proposed caller walk would answer it.
- **Hono's path state is per instance and order dependent.** The model replays
  each file's calls in source order to know which path a call (or a `use()`)
  without one reuses, and treats a `basePath()` or bare `route(path)` clone as
  a new instance. Calls spread over
  several files on one app, or inside loops and conditions, are read as if they
  run once, in source order.
- **`route()` copies routes when it runs.** Routes added to a sub-app after the
  mount are left out only when both calls are top-level statements of one
  module; anything else is assumed to run before the mount.
- **No value-shape analysis.** A response's status is read when it is a literal
  (or a const holding one); `ReturnType`, generics and computed statuses are
  `null`.

## Not in this model

Separate packages with their own majors, candidates for their own models:
`@hono/zod-validator` (`zValidator`), `@hono/zod-openapi` (`OpenAPIHono`,
`createRoute`, `app.openapi`), `@hono/node-server` (`serve`). Hono 3's
middleware (`hono/cookie`, `hono/jwt`...) is recognized by import like any
Hono export, but not modeled beyond that. Their apps and
middleware are not recognized here.

## Where callback rules would help

- Route handlers and middleware (`get`, `use`, `on`...) are called with a
  `Context` and, for middleware, `next`.
- `onError(fn)` calls `fn(err, c)`; `notFound(fn)` calls `fn(c)`.
- `validator(target, fn)` calls `fn(value, c)`.
- `createMiddleware(fn)` and `createFactory().createHandlers(...fns)` return
  functions Hono calls the same way.
- `stream(c, fn)`, `streamText(c, fn)` and `streamSSE(c, fn)` call `fn` with a
  stream.

Today the model reads these shapes syntactically and doesn't depend on rules.

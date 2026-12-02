# @codemod-models/axum-0.7

Reads Axum 0.7 code for jssg codemods: routers and their paths, handlers and
their extractors, state, middleware and layers, `axum::serve`, and
WebSockets. It names everything by its canonical Axum path
(`axum::routing::get`), so a codemod doesn't care how a file imported it.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { axum } from "@codemod-models/axum-0.7";

const { routeTable } = axum();
await step("List routes", forEachFile({ include: ["src/**/*.rs"] }, (file) => {
  const root = parse(file, { language: "rust" }).root();
  return routeTable(root).map((r) => `${r.methods.join(",")} ${r.path}`);
}));
```

Every helper throws, naming the file and what its crate declares, when the
file's crate isn't on Axum 0.7: Cargo.lock's version for the crate's `axum`
(its own requirement or the workspace's), else the lowest version the
requirement accepts. `axum({ checkVersion: false })` reads anyway.

## Rust in two minutes

A Rust **crate** is a package; its manifest is `Cargo.toml`, and Cargo.lock
pins the versions installed. A file brings names in with `use`, like an
`import`:

```rust
use axum::{routing::get, Router};       // import { get } from "axum/routing"; import { Router } from "axum"
use axum::extract::Path as P;           // import { Path as P } from "axum/extract"
use axum::extract::*;                   // import * from "axum/extract", unqualified
```

A **handler** is an `async fn`. Each parameter is an **extractor**: its
*type* says what to read from the request. `Path<u32>` reads a path capture,
`Json<T>` parses the body, `State<S>` gets the app's shared state:

```rust
async fn get_user(Path(id): Path<u32>, State(db): State<Db>) -> Json<User> { ... }
//                ^^^^^^^^  pattern: unwraps the value      ^^^^^^^^^^ the response
```

A **router** maps paths to handlers. In 0.7 `:name` captures one segment and
`*name` the rest:

```rust
let app = Router::new()
    .route("/users/:id", get(get_user).delete(delete_user))
    .nest("/api", api_router())                 // every api route under /api
    .layer(TraceLayer::new_for_http())          // middleware around everything above
    .with_state(db);
```

`Option<Query<T>>` makes an extractor optional: in 0.7 it is `None` whenever
the extractor fails. A crate makes its own extractors by implementing
`FromRequestParts` (or `FromRequest` for the body), under `#[async_trait]`.

## What it reads

| Helper | Returns |
| --- | --- |
| `apiOf(path)`, `isApi(path, api)`, `resolvePath(path)`, `findApiRefs(node)` | The canonical Axum item a path names, through `use` items (aliases, groups, globs, `self`), the crate's Cargo name for axum (`web = { package = "axum" }`), and `pub use` re-exports in the crate's own modules. A local `fn get()` is never Axum's. |
| `findRouters(node)`, `routerOf(expr)` | Routers started in a node (`Router::new()`, a `Router` parameter, a call to a function returning one) and the calls made on each, across modules. |
| `findRoutes(node)` | `.route()` and `.route_service()`: path, captures, methods (`get(a).post(b)`, `on(MethodFilter::GET.or(...))`, bound method routers) and handlers. |
| `findNests`, `findMerges`, `findFallbacks`, `findLayers`, `findWithState` | The other router calls, with their arguments. |
| `routeTable(root)` | Every route a router serves, with full paths, following `nest`, `merge` and functions returning routers. |
| `handlerOf(expr)`, `extractorsOf(fn)` | A handler's `fn` or closure, and each parameter as an extractor: its Axum item, `Option`/`Result` wrapper, binding, whether it reads the body, and the crate's impl for its own types. |
| `findExtractorImpls`, `findExtractorDerives`, `findAsyncTraitUses` | `impl FromRequestParts`/`FromRequest` (rejection type, `#[async_trait]`), `#[derive(FromRequestParts)]` structs, and `#[async_trait]` attributes with the trait they're on. |
| `findMiddleware(node)` | `from_fn`, `from_fn_with_state`, `from_extractor`, `map_request`, `map_response` and their `_with_state` forms, with the function they wrap. |
| `findServes(node)` | `axum::serve(listener, app)` with `into_make_service*`, `with_graceful_shutdown` and `tcp_nodelay`. |
| `findUpgrades`, `findSockets`, `findSocketCloses`, `findMessageUses`, `findCloseFrames` | WebSocket upgrades, sockets (typed parameters and `on_upgrade` closures), `socket.close()`, `Message::Text(..)` and friends built or matched, and `CloseFrame`s. |

Exported without a version check: `parsePath`, `formatPath`, `paramsOf`,
`joinPaths` (0.7 path syntax); `EXTRACTORS`, `MIDDLEWARE`, `HTTP_METHODS`;
`rustString`; the Cargo readers `manifestOf`, `workspaceManifestOf`,
`dependencyOn`, `cargoDependencies`, `lockedVersions`, `crateNames`,
`cargoMajor`, `parseToml`.

## What it writes

| Helper | Does |
| --- | --- |
| `setPath(record, path)` | Rewrites a route's or nest's path (a string, or a function of its parts), in the literal or the `const` it names. Throws for a path built at run time. |
| `removeRoute(route)` | Removes a `.route()` call from its chain. |
| `addRoute(router, { path, method, handler })` | Adds `.route(path, method(handler))`, importing the method function. |
| `addLayer(router, layer)` | Adds `.layer(layer)` at the end of a router's chain. |

```rust
// before
let app = Router::new().route("/users/:id", get(show));
// after setPath(route, "/people/:id"), addRoute(router, { path: "/people", method: "post", handler: "create" })
use axum::routing::post;
let app = Router::new().route("/people/:id", get(show))
    .route("/people", post(create));
```

Gaps are in [GAPS.md](./GAPS.md).

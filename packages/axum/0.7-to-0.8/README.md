# @codemod-models/axum-0.7-to-0.8

Migrates Axum 0.7 code to 0.8. It reads the code with
[`@codemod-models/axum-0.7`](../0.7/README.md) and takes what 0.8 accepts
(its path syntax, which extractors still work inside `Option`) from
[`@codemod-models/axum-0.8`](../0.8/README.md).

```sh
codemod run .                          # in this directory, against a Rust project on Axum 0.7
codemod run . --param exactOptional=true
```

`workflow.ts` rewrites every `.rs` file of each crate on Axum 0.7 (Cargo.lock's
version, else its requirement), logs what it leaves for a person (file and
line for each), then edits each changed crate's Cargo.toml and the
workspace's: `axum` 0.7 → 0.8, `axum-core` and `axum-macros` 0.4 → 0.5,
`axum-extra` 0.9 → 0.10, keeping each requirement's operator. It adds
`axum-extra` when `Host` moved there, `async-trait` when a trait still needs
it, and axum-extra's `multipart` feature (no longer a default) when its
`Multipart` is used; it drops a crate's `async-trait` when no file mentions
it any more. Run `cargo build` afterwards to update Cargo.lock.

On [atuin](https://github.com/atuinsh/atuin) (atuin-server, axum 0.7) it took
33 seconds and wrote the same diff as the project's own migration commit; the
crate builds on axum 0.8.8. On 39 of Axum 0.7.9's own examples it took 38
seconds; all 39 build on 0.8.9 and their tests pass.

## What it rewrites

```rust
// before (0.7)
use axum::{async_trait, extract::{FromRequestParts, Host, Query}, routing::get, Router};
use axum::extract::ws::{CloseFrame, Message, WebSocket};

#[async_trait]
impl<S: Send + Sync> FromRequestParts<S> for User { /* async fn from_request_parts */ }

let app = Router::new()
    .route("/users/:id/files/*path", get(file))
    .nest("/", api());

async fn list(page: Option<Query<Page>>, Host(host): Host) {}

async fn ws(socket: WebSocket, name: String) {
    socket.send(Message::Text(name)).await.ok();
    socket.close().await.ok();
}

axum::serve(listener, app).tcp_nodelay(true).await?;

// after (0.8)
use axum::{extract::{FromRequestParts, Query}, routing::get, Router};
use axum_extra::extract::Host;
use axum::extract::rejection::QueryRejection;
use axum::serve::ListenerExt;

impl<S: Send + Sync> FromRequestParts<S> for User { /* async fn from_request_parts */ }

let app = Router::new()
    .route("/users/{id}/files/{*path}", get(file))
    .merge(api());

async fn list(page: Result<Query<Page>, QueryRejection>, Host(host): Host) {
    let page = page.ok();
}

async fn ws(mut socket: WebSocket, name: String) {
    socket.send(Message::Text(name.into())).await.ok();
    socket.send(Message::Close(None)).await.ok();
}

axum::serve(listener.tap_io(|tcp| {
    let _ = tcp.set_nodelay(true);
}), app).await?;
```

## Optional extractors

`Option<X>` changed meaning. In 0.7 it was `None` whenever `X` failed. In 0.8
it is `None` only when the value is absent, and a present but invalid value
rejects the request; and it only compiles for extractors with an
`OptionalFromRequestParts` impl (`Path`, `Json`, `Extension`, `MatchedPath`,
`Multipart`, axum-extra's `Host` and `TypedHeader`).

By default the migration rewrites the `Option<X>` that would no longer compile
(`Query`, `Form`, `ConnectInfo`, the crate's own extractors...) to
`Result<X, XRejection>` plus `.ok()`, which keeps 0.7's meaning exactly, and
leaves the others as `Option`, with a warning that their meaning changed.
`exactOptional=true` rewrites them all, so nothing changes meaning.

## Helpers

`src/index.ts` exports each step so other workflows can compose them. Each
returns changes for `commitChanges()` and never commits; helpers that add an
import can return the same edit, so pass their changes through `unique()`
(which `migrateFile` does).

| Helper | Does |
| --- | --- |
| `migratePaths(root)`, `convertPath(path)` | Route and nest paths (in the literal or the `const` they name) in 0.8 syntax, braces in literal text doubled. |
| `migrateTypedPaths(root)` | `#[typed_path("...")]` strings for axum-extra's `TypedPath`. |
| `migrateRootNests(root)` | `.nest("/", r)` → `.merge(r)`, `.nest_service("/", s)` → `.fallback_service(s)`: 0.8 panics on a root nest. |
| `migrateAsyncTrait(root)` | Removes `#[async_trait]` from `FromRequestParts`/`FromRequest` impls and the `axum::async_trait` import; on other traits points it at the `async-trait` crate. |
| `migrateOptionalExtractors(params)`, `optionalsToRewrite(root, options)` | `Option<X>` parameters of async handlers to `Result<X, Rejection>` and a `let x = x.ok();`. |
| `migrateHost(root)` | `axum::extract::Host` → `axum_extra::extract::Host`. |
| `migrateWebSockets(root)` | `.into()` on message payloads and close reasons (`Cow::from(x)` becomes `x.into()`); `socket.close()` → `socket.send(Message::Close(None))`. |
| `migrateServe(root)` | `.tcp_nodelay(true)` → `listener.tap_io(...)`; `.tcp_nodelay(false)` is dropped. |
| `migrateFile(root, options)` | All of the above, and what the crate's Cargo.toml now needs. |
| `findFindings(root, options)` | What it leaves for a person: paths built at run time (a problem when the template has a 0.7 capture), `Option` extractors kept with a new meaning, `Option` fields of `#[derive(FromRequestParts)]` structs, tuple `Path<(..)>` extractors whose arity doesn't match the route (0.8 rejects those requests). |
| `migrateManifest(text, needs)`, `onAxum07(file)` | The Cargo.toml edit, as text so comments and layout stay. |

## Left for a person

- **Paths passed through a helper.** `fn route(path: &str, ..) { Router::new().route(path, ..) }`
  is logged as a path built at run time; the literals at its call sites are not
  rewritten.
- **`Sync` handlers and services.** 0.8 requires handlers' futures and
  services to be `Sync`; the compiler names the ones that aren't.
- **Paths in comments and docs** (`//! GET /users/:id`) stay as written.
- **Other crates still on axum 0.7.** A dependency built for 0.7 (an
  extension crate) keeps 0.7 in the build; Cargo.lock shows both versions.
- **A manifest that declares axum as a `[dependencies.axum]` table** is
  bumped, but `axum-extra` and `async-trait` aren't added next to it.

Gaps in jssg are in [GAPS.md](./GAPS.md).

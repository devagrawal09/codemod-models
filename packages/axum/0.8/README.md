# @codemod-models/axum-0.8

Reads Axum 0.8 code for jssg codemods: routers and their paths, handlers and
their extractors, state, middleware and layers, `axum::serve`, and
WebSockets. It has the same shape as
[`@codemod-models/axum-0.7`](../0.7/README.md), which explains the Rust
basics; this page covers what 0.8 reads differently.

```ts
import { axum } from "@codemod-models/axum-0.8";

const { findRoutes, extractorsOf } = axum();
for (const route of findRoutes(root)) {
  for (const h of route.handlerNodes) console.log(route.path, extractorsOf(h));
}
```

Every helper throws, naming the file and what its crate declares, when the
file's crate isn't on Axum 0.8; `axum({ checkVersion: false })` reads
anyway.

## Paths

0.8 writes captures in braces, and a literal brace is doubled:

```rust
.route("/users/{id}", get(show))       // 0.7: "/users/:id"
.route("/files/{*path}", get(file))    // 0.7: "/files/*path"
.route("/{{raw}}", get(raw))           // matches the literal "/{raw}"
```

`parsePath`, `formatPath` and `paramsOf` read and write that syntax.
`rejectedSegments(path)` lists the segments 0.8 panics on at startup: a
segment that still starts with `:` or `*`, unless the router calls
`.without_v07_checks()` (which `findWithoutV07Checks` finds).

## Optional extractors

In 0.7 `Option<X>` was `None` whenever `X` failed. In 0.8 it needs `X` to
implement `OptionalFromRequestParts` (or `OptionalFromRequest`), and means
"`None` when absent, a rejection when present but invalid":

```rust
async fn h(user: Option<Path<u32>>) {}            // compiles: Path has the impl
async fn h(q: Option<Query<Params>>) {}           // doesn't compile in 0.8
async fn h(q: Result<Query<Params>, QueryRejection>) { let q = q.ok(); }  // 0.7's meaning
```

`EXTRACTORS[api].optional` is true for the ones that have the impl: `Path`,
`MatchedPath`, `Extension`, `Json`, `Multipart`, and axum-extra's `Host` and
`TypedHeader`. Each `Extractor` from `extractorsOf` carries `optional`, true,
false, or null when unknown; a crate's own type counts as optional when the
crate implements `OptionalFromRequestParts` for it (`ExtractorImpl.optional`).

## Other 0.8 differences

| 0.7 | 0.8 | Read with |
| --- | --- | --- |
| `#[async_trait] impl FromRequestParts` | plain `impl FromRequestParts` with `async fn` | `findExtractorImpls`; no `findAsyncTraitUses` |
| `axum::extract::Host` | `axum_extra::extract::Host` | `apiOf` |
| `Message::Text(String)` | `Message::Text(Utf8Bytes)`; `Binary`, `Ping`, `Pong` take `Bytes` | `findMessageUses` |
| `socket.close()` | gone: send `Message::Close(None)` | no `findSocketCloses` |
| `serve(..).tcp_nodelay(true)` | `listener.tap_io(\|tcp\| ...)` with `axum::serve::ListenerExt` | `findTapIos` |
| | `.method_not_allowed_fallback(h)` | `findFallbacks` (kind `method_not_allowed_fallback`) |
| | `NoContent` response | `apiOf` |

Writers (`setPath`, `removeRoute`, `addRoute`, `addLayer`) work as in 0.7,
in 0.8 path syntax.

Gaps are in [GAPS.md](./GAPS.md).

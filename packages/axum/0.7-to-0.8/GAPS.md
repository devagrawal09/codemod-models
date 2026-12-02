# jssg gaps the migration ran into

Gaps in reading Axum code are in the models' GAPS.md ([0.7](../0.7/GAPS.md),
[0.8](../0.8/GAPS.md)).

- **`remove()` takes comments it shouldn't, in Rust.** Removing
  `#[async_trait]` also removed the `// we must implement FromRequest...`
  comment above it, which describes the impl; removing a `use` line also
  removed a `//!` doc block above it, across a blank line. The migration
  removes the node's line itself (`removeLine`), by adjusting the edit
  `node.replace("")` returns.
- **`ensureImport` sees an import that the same commit removes.** Moving
  `Host` (remove `axum::extract::Host`, import `axum_extra::extract::Host`)
  gave `use axum_extra::extract::Host as Host2;`. The migration writes that
  `use` line itself.
- **`ensureImport` for Rust adds a `use` line after the last one** instead of
  merging into an existing group (`use axum::extract::rejection::QueryRejection;`
  beside `use axum::{extract::Query, ...}`).
- **No Cargo.toml editing.** `codemod/deps` can't bump a Cargo dependency, and
  edits need a parsed file, so the workflow rewrites Cargo.toml as text and
  writes it with `createFile`.
- **No types.** Whether a `CloseFrame` reason is a `String`, `&str` or a
  `Cow<str>` decides whether `.into()` compiles; the migration only sees
  `Cow::from(..)`, `Cow::Borrowed(..)` and `Cow::Owned(..)` calls.
- **No caller walk.** A path passed to a helper function (`route(path, ..)`)
  is only logged, since its literals live at the call sites.
- **rust-analyzer's load seems to dominate the run.** With a release CLI the
  migration took 33 seconds on atuin and 37 to 44 on Axum's examples. The
  specs, which never load it, take well under a second each, so most of that
  looks like the first semantic call (a handler in another module).

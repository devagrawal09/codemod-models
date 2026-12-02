# jssg gaps the Axum models ran into

## Semantic analysis (Rust)

- **Definitions never reach dependency crates.** `symbols("rust").definition`
  resolves names inside the workspace only, so `axum::routing::get` can't be
  followed into axum's source. The models resolve Axum items syntactically,
  through `use` items, globs, aliases, the crate's Cargo name for axum and
  `pub use` re-exports, and use the semantic resolver only for the crate's own
  items (a handler in another module, a re-exporting module).
- **Loading rust-analyzer is slow in a debug CLI.** The first semantic call
  costs 40 to 70 seconds per run with a debug build and about 8 seconds
  with a release build. The models skip it for bare names no `use crate::...`
  or crate-local glob could bring in, so most files never load it.
- **Paths inside a token tree can't be resolved.** `#[derive(FromRequestParts)]`
  and macro arguments are token trees, not paths, so `definition` returns
  nothing for them. Derives are matched by their text against the file's
  `use` items.

## Cargo

- **No TOML grammar and no Cargo support in `codemod/deps`.** `semver` takes
  `{ ecosystem: "cargo" }`, but `dependencies()` reads only npm-style
  manifests. The models read Cargo.toml and Cargo.lock with a small TOML
  reader (`src/cargo.ts`): tables, dotted keys, inline tables, `package =`
  renames and `workspace = true` inheritance.

## Edits

- **`ensureImport` for Rust adds a separate `use` line.** With
  `use axum::{routing::post, Router};` in the file, importing `get` adds
  `use axum::routing::get;` instead of extending the group. It compiles;
  rustfmt doesn't merge it either.
- **The QuickJS transpiler rejects TypeScript parameter properties**
  (`constructor(readonly text: string)`) with `UnsupportedSyntax`. The models
  declare fields instead.
- **`SgNode.kind()` is typed as the grammar's kind union**, so string methods
  on it need `String(node.kind())`.

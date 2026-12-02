# Handoff: Axum framework models and the 0.7 to 0.8 migration

## Goal
Dev's ask (Dec 2): "Keep building more models for more frameworks, including non js. Test migration workflow on more oss apps."
This thread's slice: Rust/Axum community models in github.com/devagrawal09/codemod-models under @codemod-models:
axum/0.7, axum/0.8, and the axum/0.7-to-0.8 migration workflow, tested on real OSS Axum 0.7 projects with cargo build.

## Done (all pushed)
- Repo: https://github.com/devagrawal09/codemod-models, branch `main`, commit `60c8554`
  ("Add Axum 0.7 and 0.8 models and the 0.7 to 0.8 migration", authored as Dev, no attribution). No PRs.
- `packages/axum/0.7` (`@codemod-models/axum-0.7`): 44 specs. Routers, routes, nest/merge/fallback/layer/with_state,
  route table, handlers and extractors (incl. the crate's own FromRequestParts impls and derives, #[async_trait]),
  middleware, axum::serve, WebSockets; writers setPath/removeRoute/addRoute/addLayer; Cargo.toml/Cargo.lock readers.
- `packages/axum/0.8` (`@codemod-models/axum-0.8`): 47 specs. Same shape with {param} paths, Optional extractors,
  tap_io, method_not_allowed_fallback, without_v07_checks, rejectedSegments.
- `packages/axum/0.7-to-0.8` (`@codemod-models/axum-0.7-to-0.8`): 26 specs. workflow.ts + helpers: paths, typed_path,
  root nest -> merge / fallback_service, async_trait removal, Option extractors -> Result + .ok(), Host -> axum_extra,
  WebSocket payload .into() (Cow::from unwrapped), socket.close(), tcp_nodelay -> tap_io, Cargo.toml bumps
  (axum 0.8, axum-core/macros 0.5, axum-extra 0.10 + multipart feature, add/remove async-trait). Findings logged for
  run-time paths, kept Option meaning changes, derive Option fields, Path tuple arity.
- READMEs (Rust explained with examples) and GAPS.md in each package; root README tables updated.
- Real runs (release CLI /home/user/codemod/target/release/codemod built from codemod engine/2.1, unchanged):
  - atuin c2fa6048 (crates/atuin-server): 33s, diff byte-identical to the human migration commit 84f1867a; builds on axum 0.8.8.
  - 39 of Axum 0.7.9's own examples (copied into a standalone workspace with crates.io deps): 38s; all 39 pass
    `cargo check --workspace --all-targets` on axum 0.8.9; tests pass in testing, testing-websockets, customize-path-rejection.
    Differences from the hand-migrated axum-v0.8.0 examples are style (from_static vs .into()) or unrelated refactors.

## Not done
- No second third-party app beyond atuin (the Axum examples stand in). Candidates: any OSS server crate on axum 0.7.
- Gaps listed under "Left for a person" in packages/axum/0.7-to-0.8/README.md are not automated
  (paths passed through helper fns, Sync bounds, paths in comments, other crates still on 0.7, [dependencies.axum] table form
  gets bumped but no axum-extra/async-trait added beside it).

## Decisions waiting on Dev (my picks applied)
1. Package naming for 0.x: axum-0.7 / axum-0.8 / axum-0.7-to-0.8, following drizzle-0 (CONVENTIONS.md is silent). Alternative: axum-0 for both (wrong: 0.7 and 0.8 are breaking majors).
2. Option extractors: default rewrites only the ones that stop compiling (Result + .ok(), keeps 0.7 meaning) and warns on the rest; `--param exactOptional=true` rewrites all. Alternatives: always rewrite all (noisier diff, zero semantic change), or never rewrite (doesn't compile).
3. Cargo.toml edited as text (keeps comments/layout) because codemod/deps has no Cargo support.
4. The models read axum-extra, axum-core, axum-macros and http items too (all under one model).

## Resume
```sh
cd ~/codemod-models && git pull && npm install
# build the CLI from codemod engine/2.1 (draft PR #2533), release mode (RA is slow in debug)
cd ~/codemod && git checkout engine/2.1 && cargo build --release -p codemod
export CODEMOD_BINARY=~/codemod/target/release/codemod
for p in 0.7 0.8 0.7-to-0.8; do (cd ~/codemod-models/packages/axum/$p && npx tsc --noEmit -p . && node --test "tests/**/*.test.ts"); done
# run the migration on a project (commit first; the run refuses a dirty tree)
$CODEMOD_BINARY workflow run -w ~/codemod-models/packages/axum/0.7-to-0.8/workflow.ts -t /path/to/project
cd /path/to/project && cargo check --workspace --all-targets
```
Reproduce the examples test: clone tokio-rs/axum at tag axum-v0.7.9, copy examples into a new workspace, replace
`path = "../../axum"` with `version = "0.7"` (axum-extra 0.9, axum-macros 0.4), cargo check, commit, run the workflow.

## Known issues / 2.1 gaps (also in the GAPS.md files)
- symbols("rust").definition doesn't reach dependency crates; Axum items resolved through `use` lines.
- remove() deletes Rust comments above the node (even `//!` across a blank line); migration uses its own removeLine.
- ensureImport for Rust adds a new `use` line instead of merging into a group, and doesn't see an import removed in the same commit (gave `Host as Host2`).
- No TOML grammar / Cargo support in codemod/deps.
- No caller walk: paths passed to helper functions are only logged.
- Token-tree paths (derive args, macros) can't be resolved.
- QuickJS transpiler rejects TS parameter properties; SgNode.kind() needs String().
- Runs take 33-38s, probably mostly rust-analyzer loading (not measured).

## Where things live
- Code/docs: codemod-models main, packages/axum/{0.7,0.8,0.7-to-0.8}, plus docs/handoff/axum.md (copy of this file).
- Working notes: /mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RNPfaUsweX3Ku5Zo4pfVHHu/working-notes.md
- Local-only test workspaces (container, not pushed, reproducible as above): /home/user/oss/atuin (restored clean),
  /home/user/oss/axum-examples, /home/user/oss/axum-0.7.9, /home/user/oss/axum-0.8.0.

# Dependency APIs omit physically readable ignored inputs

Reproduced on macOS with CLI 2.2.1 and 2.3.0. Run `bash repro.sh /path/to/codemod`
once per CLI. The script uses Git and `jq`, makes a fresh local Git fixture, and
does not install packages or run an app. It changes only `.gitignore` between
each visible/ignored pair.

- **Lockfiles:** Visible `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock` (v1)
  and `bun.lock` each appear in both graph APIs and report `shared` as a
  dependent of `server-only`. Ignored, they are still readable at the exact path
  and `deps.packageManager.lockfile` still names them. Nevertheless
  `deps.lockfiles`, `deps.skipped`, `deps.dependents()` and the
  `dependencyGraph()` callback's `graph.lockfiles` are empty.
  `dependencies({ lockfiles: "<exact filename>" }).lockfiles` throws
  `no lockfile matches <filename>` instead of reading it.
- **Manifests:** Ignoring `packages/site/` omits its `package.json` from both
  `packages()` and `packages({ all: true })`; `package("packages/site")` and
  `package("fixture-site")` both return `undefined`. Ignoring the root
  `package.json` omits it too. `files.exists/read` and
  `files.list("**/package.json", { includeIgnored: true })` still find the
  manifests. Ignoring only `pnpm-workspace.yaml` does **not** change the
  workspace inventory or `next` catalog range.

Asked of the engine: support `includeIgnored: true` on the dependency
inventory/graph API, or accept an explicit list of physical input paths that
bypasses Git filtering. This needs to cover manifests and lockfiles, including
`package()` lookup, workspace/catalog resolution and `dependencyGraph()`.
Keep the existing default for broad queries. Report physically present but
unread inputs instead of treating them as absent.

Reading known paths directly works and is the npm browser-boundary fallback.
It does not populate the engine's graph or package model. Rebuilding the other
lockfile formats, workspace membership, catalog resolution and edit tracking
in this migration would duplicate engine behavior. The migration instead
reports those graph gaps, and stops early for an omitted required manifest.

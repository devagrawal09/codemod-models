# Publish @codemod/pqc-audit 2.0.0

`packages/pqc-audit/codemod.yaml` publishes as `@codemod/pqc-audit` 2.0.0 (scope
`codemod`, as 1.0.1 was). The workflow imports `codemod/semantic`, so it needs codemod
2.2. The manifest has no engine field; `package.json` declares `codemod >=2.2.0-0`,
which the registry doesn't enforce.

`codemod publish` inlines every `@codemod-models/*` import into `workflow.ts`. It packs
everything in the package folder except `node_modules`, the publish skip list, and
what `packages/pqc-audit/.gitignore` ignores (`tests/`). With the 2.2.0 candidate the
tarball is about 595 KB and holds `workflow.ts`, `src/`, the manifest, `README.md`
and the license.

## Before you publish

- License: `codemod.yaml` says Apache-2.0, but registry 1.0.1 says MIT (and author
  "Codemod" there). Pick one and edit `codemod.yaml`.
- A version can't be published twice. Run the dry run and the bundle check first.

## Steps (once codemod 2.2.0 is on npm `next`)

```sh
cd <codemod-models checkout>
git pull --ff-only
npm install                           # root only; links the @codemod-models workspaces

# Dry run: builds the bundle and stops at auth, so nothing is uploaded
export PQC_TMP="$(mktemp -d)"
env -u CODEMOD_AUTH_TOKEN HOME="$(mktemp -d)" TMPDIR="$PQC_TMP" npx codemod@next publish packages/pqc-audit
#   -> "Not authenticated"; the bundle is $PQC_TMP/pqc-audit-2.0.0.tar.gz
tar -tzf "$PQC_TMP/pqc-audit-2.0.0.tar.gz"     # no tests/

# The bundle runs with no parameters on a fixture repository
mkdir -p "$PQC_TMP/x" && tar -xzf "$PQC_TMP/pqc-audit-2.0.0.tar.gz" -C "$PQC_TMP/x"
(cd <fixture repo> && npx codemod@next workflow run -w "$PQC_TMP/x/workflow.ts" --target . --no-interactive --allow-dirty)
ls <fixture repo>/pqc-report          # REPORT.md cbom.json findings.json report.html

npx codemod@next login
npx codemod@next publish packages/pqc-audit --format json   # tag latest
#   403: no publish rights on org codemod. 409: 2.0.0 already exists.

# Smoke test from the registry
cd <fixture repo> && npx codemod@next @codemod/pqc-audit
ls pqc-report
```

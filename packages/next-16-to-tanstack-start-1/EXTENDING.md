# Extending Next.js 16 → TanStack Start

## Run a fork

From the workflow repository root, install the workflow's workspace dependencies with
`npm install --ignore-scripts`. Use the repository-tested Codemod CLI (2.2.1 for
the examples below). Use a separate, disposable checkout of the **source** app:

```sh
CLI="$PWD/node_modules/.bin/codemod"
WORKFLOW="$PWD/packages/next-16-to-tanstack-start-1"
"$CLI" workflow run -w "$WORKFLOW" -t /path/to/source --param reportOnly=true
```

Keep the same target root and optional `--param app=apps/web` on subsequent
runs. A fork can be a separate checkout, a local branch, or a vendored copy
containing the required workspace packages. Keep the workflow outside the target
if possible so its own files are not scanned as app source.

### App dependency preparation

No planning step installs the source app's dependencies. If a proof depends on
an installed package, prepare a disposable checkout at the original revision:
use the app's pinned package manager and workspace-root lockfile (for an npm
lockfile: `npm ci --ignore-scripts`). Build the workspace dependencies required
by the relevant library, using the app's documented build command. Review any
generator or build script before running it. An installed Next bundle can prove
the static MIME profile; an installed and built compiler can prove a Vite entry.
A range in package.json does not prove either. Use a normal migration or dry
run for checks that require a shell; report-only runs source checks without them.
Compare original and migrated behaviors on separate checkouts.

## Step map

| Area | Where to extend |
|---|---|
| Selection, physical request boundary, configuration ownership | `workflow.ts` → `migration/inspect.ts`: `findNextApp`, `expectedConventions`, `checkConventionSources`, `inventoryNextApp` |
| Source facts and target route ownership | `packages/next/16/src/` and the TanStack models → `migration/route-plan.ts`: `planFileRoutes`, `planRootParams`; multiple documents in `migration/multiple-documents.ts` |
| Next config and installed plugin facts | `migration/config.ts`: `migrateNextConfig`; entry inspection in `migration/content-entry.ts`; config emission in `migration/build-setup.ts` and `migration/build-templates.ts` |
| Source edits and local stand-ins | `migration/route-output.ts`, `migration/app-code.ts`, `migration/module-rewrites.ts`, `stand-ins/` |
| Ownership audit, app write and finalization | `migration/build-setup.ts`: `checkConventionFilesMoved`; `migration/write.ts`: `writeMigration`; `workflow.ts`: `finalizeMigration` |
| Structured findings | `migration/report.ts`: `inspectNextReport`, `migratedNextReport`; the shared schema lives in `packages/migration-report` |

Keep version-specific source facts in the Next model, target-framework facts in
the corresponding TanStack model, and source-to-target decisions in the
migration. Use stable reason IDs; findings state observed effects, options with
tradeoffs, and exact rerun behavior without ranking options.

## Worked example: public HTML and JavaScript MIME

1. **Detect.** In `workflow.ts`, the step that probes the installed Next static
   handler consumes the Next 16 model's `NEXT_PUBLIC_MIME_PROBE`.
2. **Model the fact.** `packages/next/16/src/public-mime.ts` reads the installed
   handler and its bundled backend without executing them. It emits the proved
   profile, not a guess based on a version range. Add positive and unrecognized
   fingerprints to `packages/next/16/tests/public-mime.test.ts` when extending it.
3. **Emit.** Pass only a proved profile to `buildSetup` in
   `migration/build-setup.ts` and the static entry templates in
   `migration/build-templates.ts`. An unavailable fact must stay visible in the
   report; it must not be treated as a verified default.
4. **Test.** The migration's `tests/public-mime.test.ts` checks emitted and served
   headers. Use distinct tiny public HTML and JS files with a known profile,
   alongside an unrecognized backend with no claimed parity. For a runtime
   change, build and boot stock and migrated fixtures and compare exact
   Content-Type in both servers. An app name or workspace path is not a fact.

## Regenerate and gate

The Next 16 model exports checked-in TypeScript; it has no generated model
snapshot to refresh. After editing a model fact, update its exports/types,
README and model fixture, then test consumers. For stand-ins, refresh the
checked-in embedding and check it rather than hand-editing it:

```sh
npm test -w @codemod-models/next-16
npm run typecheck -w @codemod-models/next-16
npm run embed -w @codemod-models/next-16-to-tanstack-start-1
npm test -w @codemod-models/next-16-to-tanstack-start-1
npm run typecheck -w @codemod-models/next-16-to-tanstack-start-1
"$CLI" workflow validate -w "$WORKFLOW" --disable-analytics
```

For route emission, stand-ins, or HTTP behavior changes, also run
`npm run test:built -w @codemod-models/next-16-to-tanstack-start-1`
and paired loopback checks for the affected behavior. Run
`test:built:browser` on navigation, action or streaming changes. These checks
are separate from `npm test`; see [Developing](README.md#developing) for
dependencies and logs.

## Reruns and sidecars

- `--param reportOnly=true`: checks original source; does not install or migrate.
  `--param report=compatibility.json` also saves the full JSON to a **new** path
  relative to the migration target. Pick a fresh path on each run; do not target
  a marker, existing file or symlink. On refusal the app stays unchanged apart
  from that explicitly requested sidecar. A new run on fixed source replans it.
- On success `report.json` and `REPORT.md` sit beside
  `src/start/migration.json`. The finalized marker makes a same-app rerun read
  the existing result, not overwrite local output edits. An unfinished marker
  permits finalization only: lockfile work and formatting of its owned files
  may touch those files. `--param finalize=false` skips finalization;
  pairing it with `--param install=false` also skips the pinned package-manager
  version check. `install=false` alone does not skip finalization installs.
- To regenerate with changed source or a fork, start from the recorded
  **pre-migration** revision, or the separately saved source revision if the
  marker does not contain it. Fresh generation doesn't import edits from an
  old migrated tree. Match the original app selection and run parameters.

## Package a local handoff

Create `loop/next-start/<finding-id>` from the exact local integration head.
Commit the generic change, a minimal synthetic positive and refusal fixture,
their tests, and any changed generated files. Run and record the applicable
gates above and `git diff --check <base>..HEAD`. From that branch:

```sh
git format-patch --output-directory /path/to/handoff <base>..HEAD
```

Include the base commit/tree, patch hashes, commands and outcomes, and a short
PR-style description: what the report showed, which guide sections you read,
what was unclear, the supported shape and parity/refusal boundary, and any
gates not run. A synthetic repro can accompany an upstream proposal; this
handoff itself is local. Do not push, open a PR or include a held-out app. The
maintainer replays and reviews the series, then integrates approved patches
locally. Start the next branch from the new integration head.

# Extending Next.js 16 → TanStack Start

## Run a fork

Use Node 22+ (these checks were run with Node 24) and npm. Install from the
**workflow repository root**, not an individual package: the root workspace
links the versioned models and local `packages/migration-report` (2.0.0).
That report package is not a registry dependency. Keep the root workspace
declarations when vendoring. Verify the link before testing:

```sh
node --version
npm install --ignore-scripts
node --input-type=module -e 'console.log(import.meta.resolve("@codemod-models/migration-report"))'
CLI="$PWD/node_modules/.bin/codemod"
"$CLI" --version # 2.2.1 in this replay; use npx -y codemod@2.2.1 if the local binary differs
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

## Worked example: `public-static-mime-proof`

1. **Locate the finding.** `migration/report.ts` collects candidate assets in
   `publicMimeLocations` and emits the finding through `migratedNextReport`
   or `inspectNextReport`. In `workflow.ts`, “List source public HTML and
   JavaScript paths for MIME verification” inventories locations and “Read the
   selected app's installed Next public-file MIME profile” consumes the model's
   proof. Change scope in the former, proof interpretation in the latter.
2. **Model the fact.** `packages/next/16/src/public-mime.ts` reads the installed
   handler and its bundled backend without executing them. It emits the proved
   profile, not a guess based on a version range. Add positive and unrecognized
   fingerprints to `packages/next/16/tests/public-mime.test.ts` when extending it.
3. **Emit.** Pass only a proved profile to `buildSetup` in
   `migration/build-setup.ts` and the static entry templates in
   `migration/build-templates.ts` (`staticHeadersEntryText` or
   `staticProxyEntryText`). This adds the profile to the emitted
   `src/start/static-headers-entry.ts` or `static-proxy-entry.ts` call.
   An unavailable fact keeps that argument absent and leaves its finding
   visible; it must not be treated as a verified default.
4. **Test.** `tests/installed-proofs.test.ts` covers the missing/verified fact
   and the emitted argument on synthetic fixtures; run it directly from this
   package with `node --test tests/installed-proofs.test.ts`.
   `tests/public-mime.test.ts` checks emitted and served headers. Use distinct tiny public HTML and JS
   files with a known profile,
   alongside an unrecognized backend with no claimed parity. For a runtime
   change, build and boot stock and migrated fixtures and compare exact
   Content-Type in both servers. An app name or workspace path is not a fact.

## Regenerate and gate

The Next 16 model exports checked-in TypeScript; it has no generated model
snapshot to refresh. After editing a model fact, update its exports/types,
README and model fixture, then test consumers. For stand-ins, refresh the
checked-in embedding and update the hand-maintained coverage list,
`tests/stand-in-inventory.ts`, for new runtime exports. Next route facts
come from `appRouterFiles` and `routeModules` in the model and are recomputed
on each source run; update model fixtures when their shapes change. In the
migrated fixture, run its install and `npm run build`; the generated Vite
configuration produces `src/routeTree.gen.ts` from the emitted route files.
Do not hand-edit that file or commit it to the workflow unless it belongs to
a tracked fixture. If a fact/type changes, update the corresponding
`migration/report.ts` finding and assertions in the same series.

```sh
npm test -w @codemod-models/next-16
npm run typecheck -w @codemod-models/next-16
npm run embed -w @codemod-models/next-16-to-tanstack-start-1
node packages/next-16-to-tanstack-start-1/tests/tools/embed-stand-ins.mjs --check
node --test packages/next-16-to-tanstack-start-1/tests/stand-in-inventory.test.ts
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
  relative to the migration target. A refused rerun does not overwrite or delete
  a previous sidecar; if its destination already exists the run rejects that
  destination. Use a fresh filename or omit the parameter. On refusal the app
  stays unchanged apart from an explicitly requested new sidecar.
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

For example, set `APP_REPO` to the original app repository and
`SOURCE_COMMIT` to the pre-migration commit. From the fork root, without
resetting or removing the old migrated checkout, run:

```sh
scratch=$(mktemp -d)
git -C "$APP_REPO" worktree add --detach "$scratch/source" "$SOURCE_COMMIT"
CLI="$PWD/node_modules/.bin/codemod"
WORKFLOW="$PWD/packages/next-16-to-tanstack-start-1"
# Prepare original dependencies in this worktree when the finding requires it.
"$CLI" workflow run -w "$WORKFLOW" -t "$scratch/source" --param app=apps/web \
  --param install=false --param finalize=false --param report=compatibility-fork.json \
  --disable-analytics
```

Use `--param app=.` for a root app. Omit both skip parameters to exercise
normal finalization on a separate fresh source worktree; do not retry over
the previous marker when testing changed transformation logic. A
`reportOnly=true` check can use a separate sidecar name or no sidecar at all.

## Package a local handoff

Create `loop/next-start/<finding-id>` from the exact local integration head.
Commit only the generic change, its synthetic positive/refusal cases, tests,
and generated files. Changes spanning the workflow, `packages/next/16`,
a second target model, `packages/migration-report`, or root workspace
configuration belong in the same replayable series if they depend on each
other. Stage those exact paths; do not filter `format-patch` by package.
Run typecheck and tests in every changed package and each affected workflow
consumer, plus CLI validation. Preserve the full patches and separate
sanitized receipts:

```sh
# BASE is the exact integration commit; handoff-notes.md is your local review note.
git diff --check "$BASE"..HEAD
handoff=$(mktemp -d)
mkdir -p "$handoff/patches"
git rev-parse "$BASE" "$BASE^{tree}" HEAD HEAD^{tree} > "$handoff/TREES.txt"
git format-patch --full-index --output-directory "$handoff/patches" "$BASE"..HEAD
cp handoff-notes.md "$handoff/REPORT.md"
# Add only the gate logs/fixtures intended for the reviewer.
archive="$PWD/next-start-loop-handoff.zip"
(cd "$handoff" && zip -qr "$archive" TREES.txt REPORT.md patches)
shasum -a 256 "$archive" # sha256sum "$archive" is equivalent on Linux
```

Include the base commit/tree, patch hashes, commands and outcomes, and a short
PR-style description: what the report showed, which guide sections you read,
what was unclear, the supported shape and parity/refusal boundary, and any
gates not run. A synthetic repro can accompany an upstream proposal; this
handoff itself is local. Do not push, open a PR or include a held-out app. The
maintainer replies **APPROVE** or **BOUNCE**. Only approved patches go on
the local integration branch. Address a bounce on the local patch branch and
attach a replacement series with the updated receipts; if it exposed unclear
report or guide wording, describe that separately. Start the next branch
from the new integration head.

# Publishing `next-to-tanstack-start`

This directory is published to the Codemod Registry as **`next-to-tanstack-start`**. Not this directory itself: `codemod publish` uploads every file of the directory it's given that git doesn't ignore, which here would include `tests/`, `docs/` and this file. Instead, `npm run stage:registry` copies what the registry should get into a directory outside the repo, and that directory is published:

| Staged file | From |
|---|---|
| `codemod.yaml` | `registry/codemod.yaml` (the public name, version, licence, keywords) |
| `README.md` | `registry/README.md` (the registry page) |
| `workflow.ts`, `migration/*.ts`, the other `*.ts` modules, `stand-ins.generated.ts` | this directory (the `files` of `package.json`) |
| `EXTENDING.md`, `GAPS.md` | this directory (the report's workflow options point at `EXTENDING.md`) |
| `package.json` | written: name, version, `private`, `type` |
| `node_modules/@codemod-models/*` | copies of the models the workflow imports. The bundler reads them, and publish doesn't upload `node_modules` |

`codemod publish` bundles `workflow.ts` with the models it imports into one `workflow.ts` that imports only `codemod/*` modules, and uploads that with the other staged files (37 files, about 750 KB gzipped for 0.1.0). The development manifest `codemod.yaml` here is `private`, so an accidental publish of this directory isn't public.

`tests/registry-bundle.test.ts` (part of `npm test`) stages the package, runs `codemod publish` against a local HTTP server standing in for the registry (nothing is sent anywhere), unpacks the upload outside the repo and runs its bundle on a small app. It checks the file list, the manifest name and version, that the bundle imports nothing but `codemod/*` and `node:*`, and that it names no absolute path.

## Checklist

1. Start from a clean install, as a fresh clone would (the repo has no lockfile):
   ```sh
   rm -rf node_modules package-lock.json && npm install --ignore-scripts --no-audit --no-fund   # at the repo root
   ```
2. Gates, from this directory: `npm test` (it ends with the generated-output lint and format gate, `tests/tools/lint-generated.mjs --suite`), `npm run typecheck`, `npm run test:built`; `npm test` and `npm run typecheck` in `packages/next/16`; `../../node_modules/.bin/codemod workflow validate -w .`.
3. Version: the same new version in `registry/codemod.yaml` and `package.json` (the test checks they match). Don't republish a version with different contents.
4. Read `registry/README.md` as a stranger would: it's the registry page.
5. Settle the open questions below (licence, repository, scope).
6. 0.1.0 is published under this name. A new version only needs the version bump of step 3.

## Publish

```sh
cd packages/next-16-to-tanstack-start-1
STAGE="$(mktemp -d)/next-to-tanstack-start"
npm run stage:registry -- "$STAGE"
npx codemod@2.2.1 workflow validate -w "$STAGE"
npx codemod@2.2.1 login            # opens the browser; or login --api-key for CI
npx codemod@2.2.1 whoami
npx codemod@2.2.1 publish "$STAGE"
```

Use `codemod@2.2.1` or `codemod@latest`, not `codemod@next` as some Codemod docs still show: on npm, `next` is 2.1.0, which can't load this workflow.

## Check the published package

Use a clean copy of the `pages-api` fixture from `tests/fixtures/pages-api` in a temporary directory outside the checkout. From the fixture copy:

```sh
npx codemod@latest search next-to-tanstack-start
npx codemod@latest next-to-tanstack-start --param reportOnly=true --no-interactive
npx codemod@latest next-to-tanstack-start --param install=false --param finalize=false --approve=shell --no-interactive
```

Check that the first run writes nothing and the migration produces the marker and report. Compare the resulting files with a run using the staged bundle on a fresh copy of the same fixture. The local publishing contract is covered by [tests/registry-bundle.test.ts](tests/registry-bundle.test.ts); the fixture's route behavior is checked by [tests/tools/pages-api-parity.mjs](tests/tools/pages-api-parity.mjs).

**0.1.2** fixes two rewrites of package.json scripts: `corepack pnpm next start` became `corepack node …`, which isn't a command, and `echo "next start needs a build"` lost its closing quote. Known limit: only simple scripts whose next command is plain text get the fixes. One with a `$(…)`, an escaped quote, a parenthesis, a comment, a redirect, a second line, or a variable or quote in the command comes out as 0.1.1 wrote it ([GAPS.md](GAPS.md) has the list).

With `install=false finalize=false`, the same source inputs and package version should produce the same migrated tree. A full run installs from npm, so its lockfile and output can drift with the registry.

## If something is wrong

To take back 0.1.2, so that 0.1.1 is the newest version again:

```sh
npx codemod@2.2.1 unpublish next-to-tanstack-start --version 0.1.2 --dry-run
npx codemod@2.2.1 unpublish next-to-tanstack-start --version 0.1.2          # asks to confirm
npx codemod@2.2.1 search next-to-tanstack-start                             # check that it offers 0.1.1
```

Never use `--force`: it deletes all versions, 0.1.1 too. The options are from the CLI's own help (`codemod unpublish --help`, 2.2.1); this hasn't been tried against the registry.

Copies already downloaded stay downloaded, and a later version can't make a public package private. For a fix, prefer publishing the next patch version (`0.1.3`) to unpublishing. The CLI has no deprecate command. The registry records a `deprecated` flag per version, so ask Codemod if a version should carry one.

## Not done

- **Licence:** `package.json` says Apache-2.0 and the development `codemod.yaml` says MIT. `registry/codemod.yaml` says Apache-2.0. The bundle also inlines the TanStack model packages, whose `package.json` says MIT. No LICENSE file is staged.
- **No GitHub Actions trusted publishing.** That needs a public repository whose owner matches the scope. The name is unscoped.
- The report still names the workflow `next-16-to-tanstack-start-1` (`report.workflow`), and the migration marker's `migratedBy` is `@codemod-models/next-16-to-tanstack-start-1`. They're identities that existing migrated apps and tests read, so they weren't renamed.

## Known limits a reader can hit

These aren't all flagged at run time. `registry/README.md` lists them too.

- Pages Router `pages/` files other than `pages/api` aren't moved, and the report may not mention them.
- No-JS form submits: a native Server Action form submit doesn't run the action before hydration.
- Server actions don't enforce Next's request body limit, and production action error text can reach the browser.
- `install=false finalize=false` isn't read-only: on an app the workflow accepts, it writes the whole migration. `reportOnly=true` is the read-only mode.
- On a refusal there's no report file. The full findings are only in `codemod workflow status --id <run id> --format json`, and the run id is on the last line the run prints.

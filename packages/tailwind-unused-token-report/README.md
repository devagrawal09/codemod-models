# @codemod-models/tailwind-unused-token-report

A **read-only** consumer of `@codemod-models/tailwind-4`; it does not depend on the migration. It reports supported `@theme` tokens not matched by observed static JSX/HTML utilities, recognized `@apply` forms, CSS variable references or supported breakpoint/container variants. It writes no report to the target. No candidate should be deleted automatically: computed classes, unsupported naming conventions, references in other template languages, config/plugin expansions, and external consumers can hide uses. It does not follow or interpret third-party imports. Reports include counts of dynamic class attributes, legacy configs and CSS plugin references.

## Public API

- `collectFile(root: SgRoot, path?: string): FileInventory` projects printable observations using the v4 model.
- `findPotentiallyUnused(files: readonly FileInventory[]): Report` joins observations across files and sorts candidates deterministically by path and offset.

**Types:** `TokenRecord` (namespace, name, location), `FileInventory` (path, tokens, static utilities, CSS variable refs and uncertainty counts), `Report` (counts and list of potentially unused definitions). `Location` comes from the model. The workflow logs `TAILWIND_UNUSED_TOKENS` and returns the same data as the structured workflow output.

## Run

Run from this package directory against a checkout:

```sh
codemod workflow run -w . --target /path/to/checkout --no-interactive
```

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests compare the report with fact snapshots and check that no target files change.

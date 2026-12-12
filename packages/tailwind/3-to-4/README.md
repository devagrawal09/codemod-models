# @codemod-models/tailwind-3-to-4

A bounded migration: read via `@codemod-models/tailwind-3`, construct file-bound edits via `@codemod-models/tailwind-4`, and commit them only in this package's `workflow.ts`. It does not install dependencies or modify your PostCSS/Vite config.

- Requires one unambiguous CSS entry with top-level base/components/utilities in canonical order, separated only by whitespace or comments, and one root static config at most.
- Blocks the upgrade with a TODO when `@apply` uses a class defined in a legacy `components` or `utilities` layer. Register the class as `@utility` or replace the `@apply` before migrating.
- Maps supported literal `theme.extend` keys into `@theme`: colors (including common nested palettes), spacing, fonts, primitive font sizes, breakpoints, radii, shadows/blur, leading/tracking and easing. Retains the old config and flags source discovery and integration work; it does not silently discard options.
- Consolidates the directives to `@import "tailwindcss";`. Converts known shadow, drop-shadow, blur, backdrop-blur, rounding scales, and `outline-none` in static class attributes. Scope is JSX/HTML literals, at most one simple variant, and matching utilities, not JS/CSS strings generally. It cannot distinguish independently authored classes with exactly the same name; review such overrides.
- Flags plugin/dynamic/multiple configs, unsupported theme values or namespaces, interleaved/missing directives, mixed CSS entry formats, changed defaults (e.g. unqualified ring), stacked variants, and sufficiently recognizable computed classes or `@apply` uses. It does not automatically migrate plugin code, monorepo ownership, postprocessing, arbitrary variants, dynamic template expressions, generic CSS resets, or full rendered parity. Tailwind 4 source discovery, browser support and CSS defaults differ from 3.
- Source-version activation uses the old directives, not a "seen file" marker. The second run sees no old entry after a successful migration, so a newly produced `shadow-sm` is not converted a second time. Do not force a generic plan for known v4 input.

## Public API

- `summarize(root, path?): FileSummary` uses the v3 model to collect project activation/config facts and counts.
- `createPlan(facts: readonly FileSummary[]): MigrationPlan` decides whether the project can migrate and where to place theme declarations.
- `planEdits(root, path, plan): Edit[]` returns edits constructed by the v4 model. It does not commit them.
- `convertToken(token: ThemeTokenFact): ThemeVariable | null`, `renameUtility(token: UtilityFact): string | null`, and `TODO` expose bounded mappings and the marker.

**Types:** `FileSummary` (path, stylesheet/config presence and eligibility, issues, target theme variables and fact counts), `MigrationPlan` (active, stylesheet, theme, issues), `MigrationIssue` (path, message). Relevant input export types are `ThemeTokenFact` and `UtilityFact` from the old model, and `ThemeVariable` from the new model.

## Run

Run from this package directory against a checkout:

```sh
codemod workflow run -w . --target /path/to/checkout --no-interactive
```

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests cover fixture rewrites and run the workflow again on the migrated tree to check idempotence.

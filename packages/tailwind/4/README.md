# @codemod-models/tailwind-4

A standalone Tailwind CSS **4** source model for Codemod CLI 2.2.1. It reads supplied ASTs; no other version or migration is imported, and edit helpers never write a file. The package exports its TypeScript source from `src/index.ts`.

## Public API

- `readFile(root: SgRoot, path?: string): FileFacts` finds `@theme` variable declarations, `@import` and other CSS at-rules, CSS `var(--token)` references inside declarations, styled source `@plugin` and legacy `@config` references, and JSX/HTML class attributes.
- `splitUtility(raw: string): UtilityFact` exposes the base utility, variants, and important marker.
- `editClassValue(node: SgNode, original: string, next: string): Edit | null` produces a file-anchored replacement if the literal still has the original contents and can be replaced safely.
- `renderImport(): string` generates the canonical Tailwind CSS entry import.
- `formatTheme(variables: readonly ThemeVariable[]): string` validates names and safe declaration boundaries, then formats the `@theme` block; rejects duplicates.
- `replaceStylesheet(root: SgRoot, text: string): Edit` constructs a stylesheet replacement.
- `prependReview(root: SgRoot, message: string, syntax?: ReviewSyntax): Edit | null` inserts one language-appropriate review comment (before code or after an initial CSS charset; not on shebang files).
- `stagedReview(root: SgRoot, edits: readonly Edit[], message: string, syntax?: ReviewSyntax): Edit | null` folds edits and a review into one file-bound edit without staging or writing them.

**Types:** `Location` (path, UTF-8 byte start/end, one-based line and column), `LocatedFact` (location and host AST node), `FileFacts` (path, classes, directives, tokens, plugins, config, CSS references), `ClassFact`, `UtilityFact`, `DirectiveFact`, `ThemeTokenFact`, `PluginFact`, `ConfigFact` (legacy config reference), `CssReferenceFact`, `ThemeVariable` (CSS name/value), and `ReviewSyntax` (`js`, `css`, or `html`).

Inside a CSS file callback:

```ts
import { parse } from "codemod/ast-grep";
import { readFile } from "@codemod-models/tailwind-4";

const { tokens, cssReferences } = readFile(parse(file), file.path);
```

It does not follow CSS imports or load plugin/config code, and it treats computed class values as unknown. CSS parser recovery may locate only the keyword for string-valued Tailwind directives. Combine per-file facts in your own scope, and omit host nodes when serializing. Use returned edits with `commitChanges` in the workflow, passing a root parsed with its target path.

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests compare fact snapshots and check that no target files change.

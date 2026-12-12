# @codemod-models/tailwind-3

A standalone Tailwind CSS **3** source model for Codemod CLI 2.2.1. It reads ASTs supplied by the caller and never accesses or writes the target itself. Run a read per file and combine the results by the caller's project scope. No other major or migration is imported. The package exports its TypeScript source from `src/index.ts`.

## Public API

- `readFile(root: SgRoot, path?: string): FileFacts` finds direct object configuration exports in `tailwind.config.{js,cjs,mjs,ts,cts,mts}`, static `theme.extend` values, plugin entries, CSS at-rules/imports, and static JSX/HTML class attributes. A plain `satisfies`, `as`, or parenthesized wrapper is supported around the object.
- `splitUtility(raw: string): UtilityFact` separates variants and important markers while allowing colons inside brackets or parentheses.
- `editClassValue(fact: ClassFact, value: string): Edit | null` replaces a previously resolved literal, preserving its quotes; returns null on an unchanged or unsuitable replacement.
- `editDirective(fact: DirectiveFact, text: string): Edit` replaces the fact's anchored node. For recovery-only directive facts where the node is the keyword only, confirm the recorded span before replacing syntax.

**Types:** `Location` (path, zero-based UTF-8 byte start/end, one-based line and column), `LocatedFact` (location and host AST node), `FileFacts` (path, classes, directives, tokens, plugins, config), `ConfigFact` (export format, options, theme mode, completeness, dynamic content indicator), `ClassFact` (attribute, static literal or null, utility facts), `UtilityFact` (raw, base, variants, important), `DirectiveFact` (name, argument, top-level indicator), `ThemeTokenFact` (namespace/key, literal string/string list or null), and `PluginFact` (source if known and form).

Inside a file callback on a Tailwind config:

```ts
import { parse } from "codemod/ast-grep";
import { readFile } from "@codemod-models/tailwind-3";

const { config, tokens } = readFile(parse(file), file.path);
```

It does not execute imported configs, evaluate functions or spreads, resolve presets or arbitrary module graphs, or claim computed class values. CSS parser recovery can expose only a directive's keyword as its node. For durable transport serialize locations/data without the host node. For writing, use the returned edits with `commitChanges` inside a workflow, passing a root parsed from its actual target file to preserve file provenance.

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests compare fact snapshots and check that no target files change.

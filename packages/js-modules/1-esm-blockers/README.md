# @codemod-models/js-modules-1-esm-blockers

Lists, per package, what blocks its CommonJS files from going ESM, with file and line, and the require cycles
among them. Built only on [`@codemod-models/js-modules-1`](../1) (`moduleKindOf`, `findHazards`,
`findCycles`). Edits nothing.

```bash
codemod workflow run -w packages/js-modules/1-esm-blockers/workflow.ts -t /path/to/repo
```

The run's output:

- `files`: every file with CommonJS syntax: `file`, `packageJson` (the nearest), `kind` and `source` (how Node
  loads it today: `extension`, `package-type`, `syntax-detection`, `default`), `blockers` and `notes`, each a
  list of `{ kind, line }`.
- `cycles`: require and import cycles among those files (ESM hoists imports, so a cycle that works with
  CommonJS's partial `exports` can see unbound names after the move).
- `packages`: per package.json: `files`, `ready` (no blockers), `blocked`, and each blocker's count.

Blockers need more than a syntax change: `mixed-syntax`, `dynamic-require`, `conditional-require`,
`require-cache`, `require-main`, `require-extensions`, `require-value`, `module-member`, `module-value`,
`computed-export`, `export-reassigned`, `default-and-named`, `nested-export`, `defined-export`,
`dirname-write`, `top-level-this`, `sloppy-this`, `top-level-return`, `top-level-arguments`,
`with-statement`, `delete-identifier`. Notes have a known ESM form: `late-require` (imports hoist),
`nested-require` (`await import()` or `createRequire`), `json-require` (`with { type: "json" }`),
`require-resolve` (`import.meta.resolve`), `exports-read`.

A file with no blockers may still stay CommonJS under
[`js-modules-cjs-to-esm`](../cjs-to-esm), which is stricter (a leading block of requires only, `.js` files
only, callers flagged).

## Tests

```bash
npm test        # tests/workflow.test.ts
npm run typecheck
```

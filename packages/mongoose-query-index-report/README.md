# @codemod-models/mongoose-query-index-report

Read-only consumer of `@codemod-models/mongoose-8`, with no migration or cross-major knowledge. A finding means a declared field in a statically visible filter was not covered by a known index prefix. A compound index covers later keys only when preceding keys are also in the filter. `_id` and inline declared indexes count as known.

## Public API

- `reportUnindexed(root, options?) → Finding[]`: inspect through the public versioned model. Optional `InspectOptions.semanticLanguage` resolves simple imported model references.
- `encodeFindings(findings) → string`: portable JSON without AST node handles.
- `Finding`: model, fields, query and schema `Location`s, reason `"no-declared-leading-index"`. See the v8 model README for related types.

This is a candidate list, not an index or performance proof. Skips unknown fields, dynamic filters, unsupported chains, opaque schemas, and unresolvable models. Does not inspect live indexes, separately declared indexes, collation/partial predicates, or deployed query plans. The included workflow prints findings and never commits source changes.

## Run

Run from this package directory against a checkout:

```sh
codemod workflow run -w . --target /path/to/checkout --no-interactive
```

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests compare the report with fact snapshots and check that no target files change.

# @codemod-models/jest-29-focused-tests

Lists, per file, the focused tests and suites of every Jest 29 project (`.only`, `fit`, `fdescribe`)
and the skipped ones (`.skip`, `xit`, `xtest`, `xdescribe`, `.todo`), the kind of thing to catch
before a merge. It is a small codemod built only on [`@codemod-models/jest-29`](../29), to show the
model works on its own, outside a migration. It edits nothing.

```bash
codemod workflow run -w packages/jest/29-focused-tests/workflow.ts -t /path/to/project
```

The step's output:

```json
{ "files": [{ "file": "src/a.test.js",
              "focused": [{ "line": 2, "kind": "test", "call": "fit", "title": "focused" }],
              "skipped": [{ "line": 10, "kind": "test", "call": "test.skip.each([[1]])", "title": "row %i" }] }],
  "focused": 1, "skipped": 1 }
```

- Names are Jest's through the model: `@jest/globals` imports (aliases too, `check.only`) and
  injected globals; a local `it` or `describe` isn't counted.
- Files in projects on another Jest major, or in no Jest project, are skipped.
- To remove the focus, the model's `unfocus(call)` returns the edits (`fit` to `it`, `.only` dropped).

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

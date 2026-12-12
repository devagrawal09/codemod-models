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
  injected globals; an `it` or `describe` declared locally or imported from another module isn't counted.
- Namespace and default imports, `require()` and dynamic `import()` of `@jest/globals` that
  the model cannot follow are reported per file as `unread` entries with `line` and `kind`,
  even if no focused or skipped tests could be listed. They don't count toward either total.
- Files in projects on another Jest major, or in no Jest project, are skipped.
- To remove the focus, the model's `unfocus(call)` returns the edits (`fit` to `it`, `.only` dropped).

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

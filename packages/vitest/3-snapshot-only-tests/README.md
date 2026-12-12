# @codemod-models/vitest-3-snapshot-only-tests

Lists, per file, the Vitest 3 tests whose only assertions are snapshot matchers
(`toMatchSnapshot`, `toMatchInlineSnapshot`, `toThrowErrorMatchingSnapshot`, ...), and the tests
with no assertions at all: the ones that pass whatever the code does once their snapshot is
rewritten. It is a small codemod built only on [`@codemod-models/vitest-3`](../3), to show the model
works on its own, outside a migration. It edits nothing.

```bash
codemod workflow run -w packages/vitest/3-snapshot-only-tests/workflow.ts -t /path/to/project
```

The step's output:

```json
{ "files": [{ "file": "src/a.test.tsx",
              "snapshotOnly": [{ "line": 5, "title": "renders", "path": ["Button"], "matchers": ["toMatchSnapshot"], "callsCode": false }],
              "noAssertions": [{ "line": 16, "title": "smoke", "path": ["Button"], "matchers": [], "callsCode": true }] }],
  "snapshotOnly": 1, "noAssertions": 1 }
```

- An assertion counts for the innermost test whose callback holds it. The report reads
  `expect` matchers (including the test context's `expect`) and Vitest's `assert` calls. Assertions in
  helpers the test calls aren't seen, so `callsCode` says the test calls something outside its assertions
  (a helper that may assert, `expect.assertions(n)`).
- Skipped and `.todo` tests are left out; tests on Vitest's globals count when the config has
  `test.globals: true`.
- Files in projects on another Vitest major, or in no Vitest project, are skipped.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

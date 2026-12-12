# @codemod-models/sinon-19-unrestored-stubs

Lists, per file, the Sinon 19 stubs, spies, mocks and `replace*` calls that replace something on an
object and that nothing in the file restores: no `.restore()` on the double (or on `obj.method`), no
`restore()` of the sandbox it came from, no `sinon.restore()` (called, or passed as
`afterEach(sinon.restore)`) for doubles on Sinon's default sandbox. A double left in place leaks into
the tests after it. It is a small codemod built only on [`@codemod-models/sinon-19`](../19), to show
the model works on its own, outside a migration. It edits nothing.

```bash
codemod workflow run -w packages/sinon/19-unrestored-stubs/workflow.ts -t /path/to/project
```

The step's output:

```json
{ "files": [{ "file": "test/a.test.js",
              "unrestored": [{ "line": 6, "kind": "stub", "replaces": "service.get", "call": "sinon.stub",
                               "binding": "get", "sandbox": "default" }] }],
  "unrestored": 1 }
```

- Anonymous doubles (`sinon.stub()`, `sinon.fake()`) replace nothing and aren't listed.
- A restore anywhere in the file counts, in a hook or a test. A double restored by a shared helper or
  a root hook in another file is listed (see the model's GAPS.md).
- Files in projects on another Sinon major, or in no Sinon project, are skipped.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

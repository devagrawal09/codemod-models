# @codemod-models/mocha-10-overspecified-done

Lists the Mocha 10 tests and hooks whose callback takes `done` and also returns a promise: an
`async` callback, or one that returns a `.then()`/`.catch()`/`.finally()` chain, `new Promise(...)`
or `Promise.*(...)`. Mocha fails these with "Resolution method is overspecified. Specify a callback
*or* return a Promise; not both." It is a small codemod built only on
[`@codemod-models/mocha-10`](../10), to show the model works on its own. It edits nothing.

```bash
codemod workflow run -w packages/mocha/10-overspecified-done/workflow.ts -t /path/to/project
```

The step's output:

```json
{ "files": [{ "file": "test/a.js",
              "overspecified": [{ "line": 2, "kind": "hook", "call": "before", "title": null, "done": "done", "why": "async" },
                                { "line": 3, "kind": "test", "call": "it", "title": "chains", "done": "done",
                                  "why": "returns load().then(() => done())" }] }],
  "overspecified": 2 }
```

- Names are Mocha's through the model: injected globals, `mocha` imports and requires (aliases
  too); a local `it` isn't counted.
- A returned value the model can't tell is a promise (`return helper()`) isn't listed.
- Files in projects on another Mocha major, or in no Mocha project, are skipped.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

# @codemod-models/enzyme-3-implementation-details

Lists, per file, the Enzyme 3 wrapper calls that reach into a component's implementation: `state`,
`setState`, `instance`, `context` and `setContext`. Testing Library sees only the rendered DOM, so these
are what blocks a move to it: each needs the test rewritten around what the user sees. It is a small
codemod built only on [`@codemod-models/enzyme-3`](../3), to show the model works on its own. It edits
nothing.

```bash
codemod workflow run -w packages/enzyme/3-implementation-details/workflow.ts -t /path/to/project
```

The step's output:

```json
{ "files": [{ "file": "src/counter.test.js",
              "reaches": [{ "line": 8, "method": "instance", "call": "wrapper.instance()", "wrapper": "wrapper", "render": "mount" }] }],
  "total": 1, "byMethod": { "instance": 1 } }
```

- Wrappers are Enzyme's through the model: `mount`, `shallow` and `render` through any binding (aliases,
  `require`), wrapper variables assigned in hooks (`let wrapper; beforeEach(...)`), and chains through
  traversals (`wrapper.find(Child).instance()`). A local `mount` isn't counted.
- Files in projects on another Enzyme major, or in no Enzyme project, are skipped.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

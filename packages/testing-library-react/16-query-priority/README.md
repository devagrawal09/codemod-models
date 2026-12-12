# @codemod-models/testing-library-react-16-query-priority

Lists, per file of each `@testing-library/react` 16 project, the queries by test id
(`getByTestId`, `queryAllByTestId`, ...) and, when the element carrying that test id is in the same
file's JSX and has a role, the role query Testing Library's priority would use instead
(`screen.getByRole("button", { name: "Save" })`). It also lists raw DOM reads on a render result's
`container` (`querySelector`, `querySelectorAll`, `getElementsBy*`). It is a small codemod built only on
[`@codemod-models/testing-library-react-16`](../16), to show the model works on its own. It edits
nothing.

```bash
codemod workflow run -w packages/testing-library-react/16-query-priority/workflow.ts -t /path/to/project
```

The step's output:

```json
{ "files": [{ "file": "src/form.test.jsx",
              "testIds": [{ "line": 11, "query": "screen.getByTestId(\"save\")", "testId": "save",
                            "suggestion": "screen.getByRole(\"button\", { name: \"Save\" })" }],
              "containerReads": [{ "line": 15, "call": "container.querySelector(\"button.primary\")", "selector": "button.primary" }] }],
  "testIds": 1, "replaceable": 1, "containerReads": 1 }
```

- Queries are Testing Library's through the model: `screen`, `within(...)`, render results and their
  destructured queries; a local `screen` isn't counted.
- A suggestion needs the test id on a DOM element in the same file whose role the model knows
  (`button`, `a[href]`, inputs by type, headings, lists...) and whose attributes are literal; the name is
  its `aria-label` or plain text. Components rendered from other files get no suggestion.
- Files in projects on another major, or in none, are skipped.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

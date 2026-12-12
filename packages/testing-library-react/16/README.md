# @codemod-models/testing-library-react-16

`@testing-library/react` 16 for jssg codemods, with the libraries tests use beside it:
`@testing-library/dom` (its required peer since 16, whose API it re-exports), `@testing-library/user-event`
and `@testing-library/jest-dom`. It reads a file's bindings of those modules, its `render` calls and what
their results are bound to, every query (`getBy`/`getAllBy`/`queryBy`/`queryAllBy`/`findBy`/`findAllBy` ×
`Role`, `LabelText`, `PlaceholderText`, `Text`, `DisplayValue`, `AltText`, `Title`, `TestId`) through
`screen`, a render result, `within(...)` or the DOM library's container-first functions, raw DOM reads
on a result's `container`, `fireEvent` and user-event calls, jest-dom matchers, and the implicit ARIA
role of a JSX element. Its builders write imports, renders, queries, events and container reads.

Each file's project is the nearest package at or above it declaring `@testing-library/react`. The
factory checks that it declares 16 (lockfile first, else the range's lowest version) and throws
otherwise, naming the file and the declared range.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { testingLibrary } from "@codemod-models/testing-library-react-16";

// Test-id queries, per file.
export default async function main() {
  return step("test ids", forEachFile({ include: "**/*.test.{js,jsx,ts,tsx}" }, (file) => {
    const tl = testingLibrary();
    return tl.findQueries(parse(file).root()).filter((q) => q.by === "TestId").map((q) => ({ file: file.path, query: q.node.text() }));
  }));
}
```

## API

`testingLibrary({ checkVersion? })` returns the helpers below. Call it inside a step. Helpers that take
`node` work on the project of that node's file. JavaScript is read as TSX.

A name is Testing Library's when it is bound by an import or `require` of one of the four modules and
the identifier resolves to that binding: `render` from `./test-utils` or a local `screen` isn't.

### Records

- **`Import`**: `{ module, name, local, localNode, specifierNode, statementNode, style, typeOnly }`. `name` is `default`, `*` (namespace or whole `require`) or `""` (a side-effect import such as `import "@testing-library/jest-dom"`).
- **`RenderCall`**: `{ node, calleeNode, elementNode, optionsNode, options, result, index }`. `result` is `{ kind: "variable" | "destructured" | "none", nameNode, properties }`.
- **`Query`**: `{ node, method, variant, by, source, render, scopeNode, matcherNode, matcher, optionsNode, name, awaited }`. `source` is `screen`, `render` (a result variable or a destructured query), `within` or `container` (the DOM library's `getByText(container, ...)`); `name` is a role query's literal `name` option.
- **`ContainerQuery`**: `{ node, method, property, selectorNode, selector, render }` for `querySelector(All)`, `getElementsBy*` and `getElementById` on a result's `container` or `baseElement`.
- **`EventCall`**: `{ node, api, event, targetNode, argNodes, instance, awaited }`. `api` is `fireEvent` or `userEvent`; `instance` marks calls through `userEvent.setup()`.
- **`JestDomAssertion`**: `{ node, matcher, negated, subjectNode, args }`, whatever runner's `expect` it hangs off.
- **`TestIdElement`**: `{ node, tag, testId, role, name }`: a JSX DOM element with a literal `data-testid`, its role when its attributes are literal, and its plain accessible name (`aria-label`, or its only text child).
- **`Project`**: `{ dir, manifest, version, dom, userEvent, jestDom }`.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on 16; the project of a file |
| `findImports(node)`, `bindingOf(id)`, `exportOf(expr)`, `isModule(specifier)`, `importsJestDom(node)` | bindings |
| `definitionOf(id)`, `referencesOf(declaration, within?)` | scope resolution (jssg's semantic analysis, or a syntactic walk when it can't parse the file) |
| `findRenders(node)`, `findQueries(node)`, `findContainerQueries(node)`, `findWithin(node)`, `findCleanups(node)`, `parseQueryName(name)` | renders and queries |
| `findEvents(node)`, `findJestDomAssertions(node)` | events and matchers |
| `roleOf(tag, attributes)`, `jsxAttributes(opening)`, `findTestIdElements(node)` | roles |

`QUERY_TYPES` lists the query types in Testing Library's priority order; `VARIANTS`, `JEST_DOM_MATCHERS`.

### Edits and builders

```ts
tl.ensureImports(root, ["screen"]);
// import { render } from "@testing-library/react";  ->  import { render, screen } from "@testing-library/react";
tl.ensureImports(root, [{ name: "render", as: "r" }], { style: "require" });
// (new statement)  const { render: r } = require("@testing-library/react");

tl.importText([{ name: "render", as: "rtlRender" }]);   // import { render as rtlRender } from "@testing-library/react";
tl.renderText("<App />", { optionsText: "{ wrapper }" }); // render(<App />, { wrapper })
tl.queryText({ variant: "get", by: "Role", matcher: "button", optionsText: '{ name: "Save" }' });
//                                                        // screen.getByRole("button", { name: "Save" })
tl.fireEventText("change", "input", "{ target: { value: 'x' } }"); // fireEvent.change(input, { target: { value: 'x' } })
tl.userEventText("type", "input", ['"Ada"']);              // await user.type(input, "Ada")
tl.containerQueryText("view", "button.primary", { all: true }); // view.container.querySelectorAll("button.primary")
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

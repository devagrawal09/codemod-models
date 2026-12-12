# @codemod-models/enzyme-3

Enzyme 3 for jssg codemods: the `enzyme` bindings of a file (named, aliased, default and namespace
imports, `require("enzyme")` whole or destructured), its renders (`mount`, `shallow`, `render`) with the
element they render and the wrapper variable they fill, every use of that wrapper as a chain of steps
(`find`, `filter`, `at`, `first`, `text`, `props`, `exists`, `length`, `simulate`, `setProps`, `state`,
`instance`...) sorted into traversals, reads, actions and implementation reaches, the selectors those
steps take, parsed, and the adapter setup: `configure({ adapter })`, the adapter imports, and the adapter
packages a project declares.

Each file's project is the nearest package at or above it declaring `enzyme`. The factory checks that it
declares 3 (lockfile first, else the range's lowest version) and throws otherwise, naming the file and
the declared range.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { enzyme } from "@codemod-models/enzyme-3";

// Tests that read component state or instances.
export default async function main() {
  return step("implementation", forEachFile({ include: "**/*.test.{js,jsx,ts,tsx}" }, (file) => {
    const ez = enzyme();
    return ez.findImplementationUses(parse(file).root()).map((u) => ({ file: file.path, method: u.step.method, render: u.render?.api }));
  }));
}
```

## API

`enzyme({ checkVersion? })` returns the helpers below. Call it inside a step. Helpers that take `node`
work on the project of that node's file (a path string works too). JavaScript is read as TSX.

A name is Enzyme's when it is bound by an import or `require` of `enzyme` and the identifier resolves to
that binding: a parameter or local that shadows `mount` isn't Enzyme's, and neither is a `require` that
is itself a local.

### Records

- **`Import`**: `{ name, local, localNode, specifierNode, statementNode, style, typeOnly }`. `name` is the export, `default` for a default import, `*` for a namespace import or a whole `require`.
- **`RenderCall`**: `{ node, api, calleeNode, elementNode, element, optionsNode, options, typeArguments, binding, index }`. `api` is `mount`, `shallow` or `render`, through any binding (`attach`, `Enzyme.mount`).
- **`ElementFacts`**: `{ name, host, hostOnly, components, attributes, handlers, spreads, dynamicChildren }` for the JSX a render takes. `hostOnly` says every element is a plain DOM element, which is what makes `shallow` and `mount` render the same thing.
- **`WrapperBinding`**: `{ nameNode, declarator, statement, declarationKind, typed, assigned, shared, exported }`. `assigned` marks `let wrapper; beforeEach(() => { wrapper = mount(...) })`.
- **`WrapperUse`**: `{ ref, node, steps, opaque, escapes, written, render }`, one per reference to a wrapper variable. `steps` stops after the first read; `escapes` marks a wrapper passed, returned or assigned elsewhere.
- **`WrapperStep`**: `{ method, category, node, memberNode, call, args, selector, event }`. `category` is `traversal`, `read`, `action`, `implementation` (`state`, `setState`, `instance`, `context`, `setContext`), `iteration` or `unknown`.
- **`Selector`**: `css` (`compounds` with `type`, `component`, `ids`, `classes`, `attributes`, `pseudos`; `combinators`; `matchesComponents`; `domEquivalent`), `component` (a constructor), `props` (an object) or `unknown` with a reason. `domEquivalent` says `querySelectorAll` would read the selector the same way: no display names, no number or boolean attribute values (Enzyme compares those to props), no pseudo-classes.
- **`ConfigureCall`**: `{ node, statementNode, optionsNode, options, adapterNode, adapter }`. **`AdapterImport`**: an `Import` with `module` and `rendererMajor`.
- **`Project`**: `{ dir, manifest, version, adapters, companions }`. `adapters` are the declared adapter packages with the renderer major in their names; `companions` are `@types/enzyme` and `enzyme-to-json`.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on Enzyme 3, with their adapters; the project of a file |
| `findImports(node)`, `findOpaqueBindings(node)`, `bindingOf(id)`, `exportOf(expr)` | `enzyme` bindings; what an identifier or `Enzyme.x` names |
| `definitionOf(id)`, `referencesOf(declaration, within?)` | scope resolution (jssg's semantic analysis, or a syntactic walk when it can't parse the file) |
| `findRenders(node)`, `elementFacts(jsx)` | renders and their elements |
| `findWrapperUses(node)`, `chainFrom(expr)`, `findImplementationUses(node)` | wrapper chains |
| `parseSelector(node)`, `parseSelectorText(text, node)`, `isHostTypeOnly(selector)` | selectors |
| `findAdapterImports(node)`, `findConfigureCalls(node)`, `isSetupFile(node)` | adapter setup |

### Edits

```ts
ez.removeBindings(ez.findImports(root).filter((i) => i.name === "shallow"));
// import { mount, shallow } from "enzyme";   ->  import { mount } from "enzyme";
// import { shallow } from "enzyme";          ->  (statement removed)

ez.findConfigureCalls(root).flatMap(ez.removeConfigure);
// Enzyme.configure({ adapter: new Adapter() });  ->  (statement removed)
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

# @codemod-models/enzyme-3-to-testing-library-react-16

Moves Enzyme 3 tests to `@testing-library/react` 16. It reads Enzyme with
[`@codemod-models/enzyme-3`](../3), finds tests with [`@codemod-models/jest-29`](../../jest/29), and
writes with [`@codemod-models/testing-library-react-16`](../../testing-library-react/16). It rebuilds
Dot's standalone `enzyme-to-react-testing-library` codemod (batch 5): its 14 fixtures are this package's
specs, each run twice.

```bash
codemod workflow run -w packages/enzyme/3-to-testing-library-react-16/workflow.ts -t /path/to/project
```

A wrapper moves only when every use of it reads the rendered DOM the same way under Testing Library;
everything else stays as it was, and the Enzyme import it needs gets
`/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */`
above it (the file is listed in the run's `leftForYou`).

| Enzyme | Testing Library |
| --- | --- |
| `const w = mount(<X />)` in an `it`/`test`; `shallow(...)` of plain host elements with literal children | `const w = rtlRender(<X />)` |
| `w.text()` | `(w.container.textContent ?? "")` |
| `w.find(sel).length` | `w.container.querySelectorAll(sel).length` |
| `w.find(sel).exists()` | `(w.container.querySelector(sel) !== null)` |
| `w.find(sel).text()` | the one element matching `sel` (throws unless exactly one), its `textContent` |
| `w.find(sel).simulate("click")`, `simulate("change", { target: { value } })` on a host-only tree | `rtlFireEvent.click(element)`, `rtlFireEvent.change(element, { target: { value } })` on the one match |
| `import { mount } from "enzyme"` when every binding moved | `import { render as rtlRender, fireEvent as rtlFireEvent } from "@testing-library/react"` (or the `require` form), in its place |

Left for you: suite-level or `let` wrappers, renders with options or comments, `shallow` of components,
events on component trees, other selectors (descendants, attributes but `data-testid`, components,
display names, props), traversal (`first`, `at`, `children`), `props`, `state`, `instance`, `setProps`,
`Enzyme.mount` through a default import, and files with parse errors, `with` or `eval`.

The workflow holds setup-only files (`configure` and adapter imports) back. For each package declaring
Enzyme 3 where nothing was left and React is 18 or later, it removes their Enzyme setup, removes `enzyme`,
its adapters, `@types/enzyme` and `enzyme-to-json`, and adds `@testing-library/react ^16.3.0` and
`@testing-library/dom ^10.4.0`. Otherwise setup files get the TODO line, and a React below 18 is
reported (Testing Library 16 needs React 18). A package declaring another Enzyme major is left alone and
reported.

## Helpers

`src/index.ts` exports the pieces for other workflows:

- **`migrateFile(node, { setupFiles? })`**: `{ changes, left, reasons, migrated, setupOnly }` for one file. `reasons` says, per wrapper or import, why it stayed.
- **`planUse(use)`**, **`printPlan(plan, wrapper, names, tl)`**: one wrapper use to its Testing Library text, or null.
- **`stripSetup(node)`**, **`flagFile(node)`**, **`MARKER`**, **`TODO`**.

```js
// before
import { mount } from 'enzyme';
it('reads the DOM', () => {
  const wrapper = mount(<Panel />);
  expect(wrapper.find('button.primary').length).toBe(2);
  expect(wrapper.text()).toContain('Hello');
});

// after
import { render as rtlRender } from "@testing-library/react";
it('reads the DOM', () => {
  const wrapper = rtlRender(<Panel />);
  expect(wrapper.container.querySelectorAll("button.primary").length).toBe(2);
  expect((wrapper.container.textContent ?? "")).toContain('Hello');
});
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

`tests/fixtures/<case>/{input,expected}.*` are Dot's fixtures, run as `src/<case>.test.*` of a React 18
package on Enzyme 3; `tests/workflow-fixtures/<case>/{input,expected}/` run through `workflow.ts`.
GAPS.md lists where the output differs from Dot's.

# Gaps in enzyme-3-to-testing-library-react-16

## Against Dot's enzyme-to-react-testing-library

13 of Dot's 14 transform fixtures (batch 5) produce Dot's files exactly, twice over. The differences
are on purpose:

- **`commented-and-shadowed`: a shadowed name is another binding.** Dot matches wrapper uses by name, so test `two`'s `const wrapper = 'internal'` inside an IIFE made it leave the whole wrapper. The Enzyme model resolves references, so test two's wrapper moves (`rtlRender`, `wrapper.container.textContent`) and the header goes above the kept import; test one still stays (a comment inside the `mount` call). The spec holds the expected text in `CHANGED`.
- **A local `require` or `Error` is found by resolution.** Dot drops CommonJS bindings when `require` appears anywhere other than a callee, and refuses the exactly-one checks when the file mentions `Error` at all (even `new Error()`). Here a `require` is Enzyme's when it is the global, and the checks are refused only when the file declares its own `Error` (`extra.test.ts`). No Dot fixture covers either.
- **Setup files and package.json.** Dot's codemod flags a setup-only file (`configure` plus adapter) and never edits package.json. The workflow holds setup-only files back; where nothing was left in the package and React is 18 or later, it removes their Enzyme setup (emptying a file that held nothing else), removes `enzyme`, the adapters and `@types/enzyme`/`enzyme-to-json`, and adds `@testing-library/react ^16.3.0` and `@testing-library/dom ^10.4.0`. Elsewhere the setup file gets Dot's TODO line. `migrateFile` alone (the fixtures) flags setup files as Dot does. Dot has no workflow fixtures; `tests/workflow-fixtures` are this package's own.
- **Another Enzyme major** (package.json declares `enzyme` 2) is left alone and reported; Dot doesn't check versions.

What moves is otherwise Dot's rule set, kept on purpose: a `const` wrapper from `mount` (or `shallow` of plain host elements with literal children) inside an `it`/`test`, whose every use is `text()`, `find(sel).text()`, `find(sel).length`, `find(sel).exists()`, or a `click`/`change` `simulate` on a host-only tree, with Dot's selector subset (host tag, classes, ids, one `[data-testid]`). Queries by role or text, `screen`, `within` and user-event, which the Testing Library model can write, aren't used: Dot's output keeps container reads with an exactly-one check, so the move keeps Enzyme's meaning without guessing the accessible tree.

## jssg

The model gaps in [../3/GAPS.md](../3/GAPS.md), [../../testing-library-react/16/GAPS.md](../../testing-library-react/16/GAPS.md) and [../../jest/29/GAPS.md](../../jest/29/GAPS.md) apply (semantic analysis refuses JSX in `.js`; every fixture here runs through the syntactic fallback, `extra.test.ts` through semantic analysis).

- **Replacing a statement restyles its semicolons.** In a file without semicolons (`suite-scope-and-asi`), `replace(importStatement, header + "\n" + importStatement.text())` dropped the `;` Dot's header has. Workaround: the header and TODO line replace the statement's first token (`import`, `const`) with themselves in front of it. jssg: keep replacement text as given, or say which edits restyle.
- **`insertBefore` on a statement goes above its leading comments** (`/* © */`), where Dot's TODO goes below them. Workaround: the same first-token replacement.

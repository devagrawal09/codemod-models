# Gaps in the @testing-library/react 16 model

The jssg gaps in [../../enzyme/3/GAPS.md](../../enzyme/3/GAPS.md) apply here too: semantic analysis
refuses JSX in `.js` files (the model falls back to a syntactic scope walk), and a `let` without an
initializer resolves to its declarator. The vitest-3 gap with `insertBefore` on a one-specifier import
applies to `ensureImports`, which appends to the last specifier instead.

## Not read (never guessed)

- **Custom render wrappers** (`render` re-exported from `./test-utils`): not Testing Library's binding, so its calls and results aren't renders. A codemod can treat such a module as `@testing-library/react` by reading its re-export itself.
- **Queries on a value that isn't a render result, `screen` or `within(...)`** (a result passed to a helper, `const q = within(el); q.getByText(...)`): not queries.
- **Roles of components**: `roleOf` and `findTestIdElements` read DOM elements in JSX only; what a component renders isn't known. Roles follow the HTML-AAM table for the common elements; elements whose role depends on context (`header` inside `article`, `td` in a grid) get the plain answer.
- **user-event's version**: `findEvents` reads direct calls (v13) and `userEvent.setup()` instances (v14) alike; whether a direct call must be awaited depends on the declared major (`Project.userEvent`).

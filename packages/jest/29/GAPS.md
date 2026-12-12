# Gaps in the Jest 29 model

One line each: what the model needed, the workaround, what jssg would need. The gaps in
[../../react-router/5/GAPS.md](../../react-router/5/GAPS.md) (raw position edits refused,
TypeScript parameter properties, `javascript` grammar without `type_identifier`) and
[../../vitest/3/GAPS.md](../../vitest/3/GAPS.md) (no "is this a global" answer) apply here too.

- **A namespace in a type resolves to the declaration it annotates.** In `let spy: jest.SpyInstance`, `symbols().definition` gives `jest` the `spy` declarator. Workaround: a `jest` in a type is Jest's unless the file declares `jest` itself (a variable, function, namespace, or an import not from `@jest/globals`). jssg: no definition for a type namespace it can't resolve.
- **jssg's semantic analysis refuses JSX in a `.js` file** ("Unexpected JSX expression"), so every binding lookup in a React test written as `.js` threw. Workaround: `src/scope.ts` resolves identifiers by walking up the scopes for files semantic analysis can't parse (`var` hoisting across blocks ignored). jssg: take the language the caller names, or read `.js` as JSX.
- **package.json `"jest"` is JSON.** The model reads it with `JSON.parse` and has no nodes for its options, so it offers no edits there; jest.config.json the same.

## Not read (never guessed)

- **Configs built at runtime** (`require("path")`, `async () => ({...})`, spreads of a shared preset): `options` holds the literal keys, `values` is null and `unreadable` says why.
- **`projects`**, `preset` contents and `--config` paths: one project per directory.
- **Manual mocks** (`__mocks__/`) and `moduleNameMapper`: a `jest.mock("x")` without a factory is a module mock with no exports; the model doesn't look for the file it would load.
- **`require()` of the module under test**: the model reports `jest.mock` calls and their factories; it doesn't link them to the imports or requires they affect.

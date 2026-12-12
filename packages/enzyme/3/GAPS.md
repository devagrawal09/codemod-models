# Gaps in the Enzyme 3 model

One line each: what the model needed, the workaround, what jssg would need. The gaps in
[../../react-router/5/GAPS.md](../../react-router/5/GAPS.md) (raw position edits refused, TypeScript
parameter properties) apply here too.

- **jssg's semantic analysis refuses JSX in a `.js` file.** `symbols("tsx").definition` throws "Unexpected JSX expression" for `src/a.test.js` holding `mount(<A />)`, though the file parses as TSX; most Enzyme suites are `.js` with JSX. Workaround: `src/scope.ts` falls back, per file, to a syntactic walk up the scopes (parameters, block and program declarations, imports, loop and catch bindings), which ignores `var` hoisting across blocks and `with`. jssg: take the language the caller names, or read `.js` as JSX.
- **A `let` without an initializer resolves to its declarator.** For `let wrapper; wrapper = mount(...)`, `definition` gives the `variable_declarator`, where `const w = ...` gives the identifier. Workaround: the model maps declarators, parameters and declarations to their binding identifier. jssg: always the binding identifier.

## Not read (never guessed)

- **Wrappers that leave the variable**: a wrapper passed to a helper, returned, stored in an object or re-assigned to another variable is a use with `escapes: true`; its steps there aren't followed.
- **Which component a `find(Component)` resolves to**, or what a display-name selector matches: the model parses selectors; it doesn't render.
- **Setup files listed in a runner's config** (`setupFilesAfterEnv`): that is the runner model's to read; `isSetupFile` says whether a file only configures Enzyme.
- **`enzyme-to-json` serializers and `@testing-library`-style helpers built on Enzyme**: reported as companions in `Project`, not read in code.

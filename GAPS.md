# jssg gaps hit by the nuqs 2 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No constant evaluator.** Keys, literal lists, separators, defaults and options are all literals behind `const`s, imports, `as const` and spreads. Workaround: `staticValue()`/`resolve()` in `src/values.ts`, built on `symbols().definition`. The React model has none and other models will write their own. Needed: `evaluate(node)` in `codemod/ast-grep`, through consts and imports, with an explicit "unknown" result.
- **Keys from props.** `function Section({ paramKey = "open" }) { useQueryState(paramKey) }` is common (four components in codemod-app). The key is decided by `<Section paramKey="visitOpen" />` at each use. Workaround: the model reports `keyParameterNode` and the default; the codemod walks JSX uses with a React model. Needed: callback rules ("a component's first parameter receives the attributes at each use"), so `dataflow` could carry the attribute value to the call.
- **Computed keys with a union type.** `[`${prefix}Users`]` where `prefix: "visit" | "grep"` has a finite set of keys. Workaround: none; the state is `dynamic`. Needed: `types(lang)` exposing a string-literal union as its members, so a template with one union hole can be enumerated.
- **Key maps built by functions.** `createKeyMap(definition)` loops over config to build parsers. Workaround: none; `dynamic`. Needed: partial evaluation of a pure function on literal arguments (or the codemod keeps a runtime shim for these).
- **`codemod/deps` is workflow-only.** Importing the model in a plain `jssg run` transform fails at load ("Failed to load codemod script: codemod/deps") even with `checkVersion: false`, where deps is never called. Workaround: run inside a workflow step. Needed: `codemod/deps` loadable in transforms (throwing only when called), or lazy module loading.
- **No file-scoped factory.** `nuqs2()` is called before any node is in hand, so the version check runs on each helper's first argument (once per file) rather than in the factory. Needed: nothing strictly; a step-level "current file" would let the factory check once.
- **Duplicate references.** `symbols().references` can list a use twice. Workaround: dedupe by file and position, as the React model does.

# jssg gaps hit by the Zod 3 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No constant evaluator.** Messages, shape keys and pick/omit masks sit behind `const`s and imports. Workaround: `staticValue()`/`resolve()` in `src/values.ts` (copied from the nuqs model), built on `symbols().definition`. Needed: `evaluate(node)` in `codemod/ast-grep`, through consts and imports, with an explicit "unknown" result.
- **Which value is a ZodError.** `catch (e)` blocks and helpers that return `result.error` are common; only `instanceof`, a type annotation or a safe parse's `.error` say so in the code. Workaround: those four patterns in `isZodError`. Needed: `typeOf(node)` naming the class of a value (`ZodError<T>`), so any receiver of `.flatten()` could be checked.
- **One package, two majors.** The `zod` package serves different majors from different subpaths depending on its version, so "which major is this file on" is per import, not per file. Workaround: the version check returns the list of modules that serve Zod 3 for the file, and the binding check filters by module. Needed: nothing; a `dependencies()` helper that maps a package's subpath exports to versions would make this declarative.
- **Aliased factories.** `import { string as text }` defeats a cheap "last name is a factory" prefilter. Workaround: collect each file's import aliases once. Needed: a `symbols().importsOf(file)` listing local name, module and exported name.
- **`codemod/deps` is workflow-only.** Importing the model in a plain `jssg run` transform fails at load. Workaround: call it inside a workflow step. Needed: `codemod/deps` loadable in transforms.

## Callback rules

- `refine(fn)`, `superRefine(fn)`, `transform(fn)` and `z.preprocess(fn, schema)`: argument 0 is called with the schema's output (the input for `preprocess`). A rule would let `dataflow` carry the parsed value's fields into the function body.
- `refine(fn, paramsFn)`: argument 1 is called with the same value as argument 0.
- `z.setErrorMap(fn)` and `errorMap` params: argument 0 is called with an issue and `{ defaultError, data }`.
- `z.lazy(fn)`: argument 0 returns the schema; today the model reads its body directly.

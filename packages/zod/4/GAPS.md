# jssg gaps hit by the Zod 4 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No constant evaluator.** Messages, shape keys and pick/omit masks sit behind `const`s and imports. Workaround: `staticValue()`/`resolve()` in `src/values.ts`, built on `symbols().definition`. Needed: `evaluate(node)` in `codemod/ast-grep`, through consts and imports, with an explicit "unknown" result.
- **Which value is a ZodError.** Only `instanceof`, a type annotation or a safe parse's `.error` say so in the code. Workaround: those patterns in `isZodError`. Needed: `typeOf(node)` naming the class of a value, so any receiver of `.flatten()` could be checked and rewritten.
- **One package, several module sets.** Which modules serve Zod 4 depends on the installed `zod` version (root and subpaths on 4.x, subpaths only from 3.25). Workaround: the version check returns the module list per file. Needed: a `dependencies()` helper mapping a package's subpath exports to versions.
- **Aliased factories.** `import { email as mail }` defeats a cheap name prefilter. Workaround: collect each file's import aliases once. Needed: `symbols().importsOf(file)`.
- **Module names in plain strings.** `vi.mock("zod/v4")` names a module outside an import, so `useRootImport` leaves it. Needed: a way to ask which strings a test runner or bundler treats as module specifiers (a callback rule for `vi.mock`/`jest.mock` argument 0).
- **`codemod/deps` is workflow-only.** Workaround: call the model inside a workflow step. Needed: `codemod/deps` loadable in transforms.

## Writing

- **Moved nodes carry their edits.** Rewriting `z.object({...}).strict()` copies the shape into a template; `code` holes carry the edits made inside them, so nested rewrites compose without ordering. No gap, worth keeping.

## Callback rules

- `refine(fn)`, `superRefine(fn)`, `check(fn)`, `overwrite(fn)`, `transform(fn)` and Mini's `z.refine(fn)`/`z.overwrite(fn)`: argument 0 is called with the schema's output (`check` with a context whose `value` is the output).
- `error` params and `z.config({ customError })`: called with an issue (`{ code, input, path, ... }`).
- A codec's `decode`/`encode` params: called with the input and output schema's values.

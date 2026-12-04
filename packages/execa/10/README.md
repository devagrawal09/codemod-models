# @codemod-models/execa-10

execa 10: `execa(file, args, options)`, `execaSync`, `execaNode` and `$` start a program with an argv array; template values are one argument each; `shell: true` makes a shell string.

`execa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `execa`, `execaSync`, `execaNode`, `$`, `$.sync`, `$.s` and of a bound method (`execa(options)(file)`) (argv); the program and arguments when `shell: true` (a shell string).
- **Propagators**: `parseCommandString` (its result is an argv array made from the text).
- **Sensitive actions**: all of them are `exec`.
- `execaCommand` and `execaCommandSync` are not in execa 10 (replaced by `parseCommandString`); code calling them is on 8 or earlier.
- Verified against execa 10.2.1 (`index.d.ts`, `types/methods/*.d.ts`, `types/arguments/options.d.ts`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `execa`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 10.2.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

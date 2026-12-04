# @codemod-models/execa-10

execa: `execa(file, args, options)` starts a program with an argv array; `execaCommand` splits a string; the `$` tag escapes its values; `shell: true` makes a shell string.

`execa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `execa`, `execaSync`, `execaNode` (argv); the string of `execaCommand` and `execaCommandSync` (split into a program and arguments); the program and arguments when `shell: true` (a shell string).
- **Sensitive actions**: all of them, and the `$` tag, are `exec`.

It knows only `execa`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 10.2.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

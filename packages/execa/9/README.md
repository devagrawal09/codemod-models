# @codemod-models/execa-9

execa 9: `execa(file, args, options)`, `execaSync`, `execaNode`, `$` and `execaCommand(text)` start a program; `shell: true` makes a shell string.

`execa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: as execa 10, and the text of `execaCommand(...)` and `execaCommandSync(...)` (its first word is the program, argv; a shell string with `shell: true`).
- **Propagators**: `parseCommandString`.
- **Sensitive actions**: all of them are `exec`.
- Verified against execa 9.6.1 (`index.d.ts`, `index.js`: the exports `execa`, `execaSync`, `execaCommand`, `execaCommandSync`, `execaNode`, `$`, `parseCommandString`). execa 6 to 8 have the same named exports without `parseCommandString`; they were not vendored.

It knows only `execa`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 9.6.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

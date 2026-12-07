# @codemod-models/execa-5

execa 5: `execa(file, args, options)`, `execa.sync`, `execa.command(text)` and `execa.node(script)` start a program; `shell: true` makes a shell string.

`execa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `execa(...)`, `execa.sync(...)`, `execa.node(...)` (the script) and the text of `execa.command(...)` and `execa.commandSync(...)` (its first word is the program, argv); the program and arguments of `execa` and `execa.sync`, and the text of `command` and `commandSync`, when `shell: true` (a shell string). `execa.node` forces `shell: false`.
- **Sensitive actions**: all five are `exec`.
- execa 5 has no `execaSync`, `execaNode`, `$`, template form or `parseCommandString`; those are 6 and later.
- Verified against execa 5.1.1 (`index.d.ts`, `index.js`, `lib/command.js`, readme). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `execa`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 5.1.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

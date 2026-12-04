# @codemod-models/cross-spawn-8

cross-spawn: `spawn(command, args, options)` and `spawn.sync` start a program; `shell: true` makes it a shell string.

`crossSpawn().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `spawn(...)` and `spawn.sync(...)` (argv); the program and the arguments when `shell: true` (a shell string).
- **Sensitive actions**: both are `exec`.

It knows only `cross-spawn`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/cross-spawn-8

cross-spawn 8: `spawn(command, args, options)` and `spawnSync` start a program; `shell: true` makes it a shell string.

`crossSpawn().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `spawn(...)` and `spawnSync(...)` (argv); the program and the arguments when `shell: true` (a shell string).
- **Sensitive actions**: both are `exec`.
- cross-spawn 8 has no default export and no `spawn.sync`; code written for 7 (`spawn.sync`, the default export) is on 7.
- Verified against cross-spawn 8.0.0 (`src/index.d.ts`, `src/index.js`, README); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `cross-spawn`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

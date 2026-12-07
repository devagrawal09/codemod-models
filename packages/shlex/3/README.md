# @codemod-models/shlex-3

shlex: `quote(text)` and `join(array)` escape arguments for a shell; `split(text)` splits a command line.

`shlex().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sanitizers**: `quote`, `join` (for a shell command): each string becomes one shell word. They do not stop a value that starts with `-` from being read as an option.
- **Propagators**: `split`.
- Verified against shlex 3.0.1 (`shlex.d.ts`, `shlex.js`) with a round-trip probe; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `shlex`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

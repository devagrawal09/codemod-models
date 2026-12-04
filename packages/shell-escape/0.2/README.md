# @codemod-models/shell-escape-0.2

shell-escape: the default export escapes an array of arguments for a shell.

`shellEscape().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sanitizers**: the default export (for a shell command).

It knows only `shell-escape`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

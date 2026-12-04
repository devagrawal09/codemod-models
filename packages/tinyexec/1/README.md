# @codemod-models/tinyexec-1

tinyexec: `x(command, args, options)` starts a program with an argv array.

`tinyexec().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `x`, `exec` and `xSync` (argv).
- **Sensitive actions**: all are `exec`.

It knows only `tinyexec`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.4.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

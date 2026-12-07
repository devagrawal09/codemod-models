# @codemod-models/foreground-child-4

foreground-child: `foregroundChild(program, args)` starts a program in the foreground.

`foregroundChild().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the program of `foregroundChild(...)` (argv).
- **Sensitive actions**: it is `exec`.

It knows only `foreground-child`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.0.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

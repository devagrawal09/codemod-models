# @codemod-models/path-is-inside-1

path-is-inside: answers whether one path is inside another.

`pathIsInside().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: the default export, used in a condition, guards a path sink.

It knows only `path-is-inside`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.0.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

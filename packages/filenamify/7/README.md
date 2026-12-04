# @codemod-models/filenamify-7

filenamify: turns a string into a valid file name, without path separators.

`filenamify().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sanitizers**: the default export (for a path).
- **Propagators**: `filenamifyPath` (its directories are kept as given).

It knows only `filenamify`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.0.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

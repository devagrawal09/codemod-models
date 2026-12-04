# @codemod-models/sanitize-filename-1

sanitize-filename: turns a string into one file name, without separators, `.` or `..`.

`sanitizeFilename().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sanitizers**: the default export (for a path, as one file name under a fixed directory). The result has no separator and is never `.` or `..`, but can be empty.
- Verified against sanitize-filename 1.6.5 (`index.js`, `index.d.ts`) with a probe (its one dependency, `truncate-utf8-bytes`, is stubbed by the identity for short strings); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `sanitize-filename`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.6.5; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

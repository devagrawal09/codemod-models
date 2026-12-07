# @codemod-models/filenamify-7

filenamify: turns a string into a valid file name, without path separators.

`filenamify().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sanitizers**: the default export (for a path, as one file name under a fixed directory): `/`, `\` and the other reserved characters are replaced, a leading run of dots before a separator is replaced, and a name of only dots becomes `!`.
- **Propagators**: `filenamifyPath` (it resolves the path and keeps its directories as given).
- Verified against filenamify 7.0.3 (`index.js`, `filenamify.js`, `filenamify-path.js`, `filenamify.d.ts`, readme). Not probed: the dependency that removes the separators (`filename-reserved-regex`) is not vendored; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `filenamify`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.0.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

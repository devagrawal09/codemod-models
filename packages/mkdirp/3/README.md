# @codemod-models/mkdirp-3

mkdirp 3: creates the directory it is given and its parents.

`mkdirp().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the path of every export that creates a directory.
- **Sensitive actions**: all of them are `fs-write`.
- mkdirp 3 has no default export.
- Verified against mkdirp 3.0.1 (`dist/mjs/index.d.ts`, `dist/cjs/src/index.d.ts`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `mkdirp`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

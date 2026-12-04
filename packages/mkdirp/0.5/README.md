# @codemod-models/mkdirp-0.5

mkdirp 0.5: creates the directory it is given and its parents.

`mkdirp().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the directory of `mkdirp(...)` (the module itself, also `.mkdirp` and `.mkdirP`) and `mkdirp.sync(...)` (a path).
- **Sensitive actions**: all are `fs-write`.
- mkdirp 0.5 takes a callback and returns nothing; it has none of the named exports of 1 and later (`mkdirpSync`, `native`, `manual`, ...).
- Verified against mkdirp 0.5.6 (`index.js`: `module.exports = mkdirP.mkdirp = mkdirP.mkdirP = mkdirP`, `mkdirP.sync`; readme) and `@types/mkdirp` 0.5.2. The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `mkdirp`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.5.6; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

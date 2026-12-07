# @codemod-models/rimraf-3

rimraf 3: deletes the paths a glob pattern matches, recursively.

`rimraf().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the pattern of `rimraf(...)` (the module itself) and `rimraf.sync(...)` (a path; a glob pattern by default).
- **Sensitive actions**: both are `fs-delete`.
- rimraf 3 has none of the named exports of 4 and later (`rimraf`, `rimrafSync`, `native`, `manual`, `windows`, `posix`, `moveRemove`); `util.promisify(rimraf)` returns a function the facts do not follow.
- Verified against rimraf 3.0.2 (`rimraf.js`: `module.exports = rimraf`, `rimraf.sync = rimrafSync`; README) and `@types/rimraf` 3.0.2. The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `rimraf`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.0.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

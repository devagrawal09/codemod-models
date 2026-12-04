# @codemod-models/glob-15

glob: a pattern, and the `cwd` it is matched under, decide which files are listed.

`glob().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the pattern and the `cwd` option of `glob`, `globSync`, `globStream`, `globStreamSync`, `globIterate`, `globIterateSync` and `new Glob(...)` (paths).

It knows only `glob`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 15.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/glob-15

glob 15: a pattern, and the `cwd` and `root` it is matched under, decide which files are listed.

`glob().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the pattern and the `cwd` and `root` options of `glob`, `globSync`, `globIterate`, `globIterateSync`, `sync`, `iterate`, `iterateSync` and `new Glob(...)` (paths).
- glob 15 has no default export and no `globStream` / `globStreamSync`; code calling them is on an older major.
- Verified against glob 15.0.0 (`dist/commonjs/index.d.ts`, `dist/commonjs/glob.d.ts`, `dist/esm/index.js`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `glob`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 15.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

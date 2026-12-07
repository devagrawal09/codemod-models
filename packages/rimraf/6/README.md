# @codemod-models/rimraf-6

rimraf 6: deletes the paths it is given, recursively.

`rimraf().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the path of every export that deletes (a path, or a pattern with the `glob` option).
- **Sensitive actions**: all of them are `fs-delete`.
- rimraf 6 has no default export.
- Verified against rimraf 6.1.4 (`dist/commonjs/index.d.ts`, `dist/commonjs/opt-arg.d.ts`, README); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `rimraf`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.1.4; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

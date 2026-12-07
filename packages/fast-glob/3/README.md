# @codemod-models/fast-glob-3

fast-glob 3: a pattern, and the `cwd` it is matched under, decide which files are listed.

`fastGlob().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the patterns and the `cwd` option of the default export, `glob`, `async`, `sync`, `globSync`, `stream`, `globStream` (paths).
- **Propagators**: `escapePath`, `convertPathToPattern` (and their `posix` and `win32` forms): they escape glob characters and keep `..` and separators.
- Verified against fast-glob 3.3.3 (`out/index.d.ts`, `out/settings.d.ts`); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `fast-glob`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.3.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

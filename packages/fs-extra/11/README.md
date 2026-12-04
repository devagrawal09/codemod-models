# @codemod-models/fs-extra-11

fs-extra: every `node:fs` call plus `copy`, `move`, `remove`, `emptyDir`, `ensure*`, `output*` and the JSON helpers; each takes a path.

`fsExtra().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: every method that takes a path (two paths for `copy`, `move`, `rename`, `copyFile`, `symlink`, `link`).
- **Sensitive actions**: writes (`writeFile`, `outputFile`, `copy`, `move`, `ensure*`, `mkdirp`, ...) are `fs-write`; `remove`, `emptyDir`, `unlink`, `rm`, `rmdir` are `fs-delete`.

It knows only `fs-extra`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 11.4.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

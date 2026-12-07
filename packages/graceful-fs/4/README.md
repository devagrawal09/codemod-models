# @codemod-models/graceful-fs-4

graceful-fs: a drop-in for `node:fs`; each call takes a path as `node:fs` does.

`gracefulFs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: every `fs` method that takes a path.
- **Sensitive actions**: the writing methods are `fs-write`, `unlink`, `rm`, `rmdir` are `fs-delete`.

It knows only `graceful-fs`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.2.12; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

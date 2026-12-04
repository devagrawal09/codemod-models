# @codemod-models/is-path-inside-4

is-path-inside: answers whether one path is inside another, by the strings.

`isPathInside().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: the default export, used in a condition, guards a path sink against `..` and absolute paths. It is lexical: its own readme says not to use it as a security mechanism, because a symlink inside the parent can point outside.
- Verified against is-path-inside 4.0.0 (`index.d.ts`, `index.js`) with a probe; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `is-path-inside`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

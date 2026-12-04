# @codemod-models/serve-static-2

serve-static: serves files under a root directory; the root decides what is served.

`serveStatic().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the `root` argument of `serveStatic(root)` (a path).

It knows only `serve-static`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.2.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

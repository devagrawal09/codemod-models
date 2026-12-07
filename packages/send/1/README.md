# @codemod-models/send-1

send: streams a file for a request path; with a `root` option the path cannot leave it.

`send().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the path of `send(req, path)` when no `root` option is given.

It knows only `send`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.2.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

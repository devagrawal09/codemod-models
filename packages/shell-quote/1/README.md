# @codemod-models/shell-quote-1

shell-quote: `quote(array)` escapes arguments for a shell; `parse(text)` splits a command line.

`shellQuote().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sanitizers**: `quote` (for a shell command): each string becomes one shell word. It does not stop a value that starts with `-` from being read as an option.
- **Propagators**: `parse`.
- Verified against shell-quote 1.12.0 (`index.d.ts`, `quote.js`) with a round-trip probe; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `shell-quote`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.12.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

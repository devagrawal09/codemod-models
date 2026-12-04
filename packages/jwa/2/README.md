# @codemod-models/jwa-2

jwa: JSON Web Algorithms; the name passed to `jwa(name)` fixes the algorithm.

`jwa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `jwa(name)` (the name), and `sign` / `verify` on what it returns.

It knows only `jwa`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/ipaddr-js-2

ipaddr.js: parses IP addresses and answers which range one is in.

`ipaddrJs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: `parse(...).range()`, `process(...).range()` and `subnetMatch`, used in a condition, guard a URL sink. They check an address, not what a host name resolves to.

It knows only `ipaddr.js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.5.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/ip-2

ip: answers whether an address is private, public or loopback.

`ip().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: `isPrivate`, `isPublic`, `isLoopback`, used in a condition, guard a URL sink. They check an address, not what a host name resolves to.

It knows only `ip`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

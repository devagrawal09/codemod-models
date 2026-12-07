# @codemod-models/ip-2

ip: answers whether an address is private, public or loopback, but misreads short, octal, decimal and mixed-case spellings, so none of its answers is a check.

`ip().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: none. `isPublic` answers `true` for `127.1`, `012.1.2.3`, `0.0.0.0`, `000:0:0000::01` and `::fFFf:127.0.0.1`; `cidrSubnet("127.0.0.0/8").contains("2130706433")` is `false` (probed on 2.0.1). Use `ipaddr.js` `process(...).range()` instead.
- Verified against ip 2.0.1 (`lib/ip.js`, `@types/ip` 1.1.3) with a probe; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `ip`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.0.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

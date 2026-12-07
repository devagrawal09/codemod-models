# @codemod-models/ip-1

ip 1: answers whether an address is private, public or loopback, but misreads short, octal, decimal and mixed-case spellings, so none of its answers is a check.

`ip().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: none. `isPublic` answers `true` for `127.1`, `012.1.2.3`, `0.0.0.0`, `000:0:0000::01`, `01200034567` and `::fFFf:127.0.0.1`; `cidrSubnet("127.0.0.0/8").contains("2130706433")` is `false` (probed on 1.1.9, as on 2.0.1). Use `ipaddr.js` `process(...).range()` instead.
- Same facts as ip 2.
- Verified against ip 1.1.9 (`lib/ip.js`, `@types/ip` 1.1.3) with a probe (`verify/probes/majors-injection-stores/address-checks.test.mjs`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `ip`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.1.9; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

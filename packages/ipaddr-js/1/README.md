# @codemod-models/ipaddr-js-1

ipaddr.js 1: parses IP addresses and answers which range one is in; it refuses the short IPv4 spellings.

`ipaddrJs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: `parse(...).range()`, `process(...).range()`, `IPv4.parse(...).range()`, `IPv6.parse(...).range()`, `subnetMatch` and `match`, used in a condition, guard a URL sink. They read four-part IPv4 spellings in any base (`0177.0.0.1`, `0x7f.0.0.1`) and single numbers (`2130706433`, `0x7f000001`) as the address they are, and refuse `127.1`, `127.0.1` and `0x7f.1` (parse throws, `isValid` false), which resolvers read as loopback: a condition that skips what `isValid` rejects lets those through. They check an address, not what a host name resolves to; a WHATWG `URL`'s `hostname` is already normalised (`127.1` becomes `127.0.0.1`). `parse(...).range()` of an IPv4-mapped IPv6 address is `ipv4Mapped`; `process(...)` unwraps it.
- `lib/ipaddr.js.d.ts` declares `subnetMatch` on an address, but 1.9.1 has it only on the module.
- Verified against ipaddr.js 1.9.1 (`lib/ipaddr.js.d.ts`, `lib/ipaddr.js`) with a probe (`verify/probes/majors-injection-stores/address-checks.test.mjs`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `ipaddr.js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.9.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

# @codemod-models/ipaddr-js-2

ipaddr.js: parses IP addresses and answers which range one is in.

`ipaddrJs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: `parse(...).range()`, `process(...).range()`, `IPv4.parse(...).range()`, `IPv6.parse(...).range()`, `subnetMatch` and `match`, used in a condition, guard a URL sink. They read short, octal, hexadecimal and decimal IPv4 spellings as the address they are. They check an address, not what a host name resolves to. `parse(...).range()` of an IPv4-mapped IPv6 address is `ipv4Mapped`, not the IPv4 range; `process(...)` unwraps it.
- `lib/ipaddr.d.ts` declares `subnetMatch` on an address, but 2.5.0 has it only on the module (`ipaddr.subnetMatch(address, ranges)`).
- Verified against ipaddr.js 2.5.0 (`lib/ipaddr.d.ts`, `lib/ipaddr.js`) with a probe; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `ipaddr.js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.5.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

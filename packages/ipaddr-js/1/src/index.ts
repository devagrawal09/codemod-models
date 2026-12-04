import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ipaddr.js",
    ecosystem: "npm",
    modules: [
      "ipaddr.js"
    ],
    modeledFor: "1.x"
  },
  checks: [
    {
      api: "process().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; 1.x refuses (parse throws, isValid is false) the two- and three-part IPv4 spellings `127.1`, `127.0.1`, `0x7f.1` that resolvers read as loopback: a condition that skips what `isValid` rejects lets them through; one that requires `unicast` (parse throwing) is complete"
    },
    {
      api: "subnetMatch",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; 1.x refuses (parse throws, isValid is false) the two- and three-part IPv4 spellings `127.1`, `127.0.1`, `0x7f.1` that resolvers read as loopback: a condition that skips what `isValid` rejects lets them through; one that requires `unicast` (parse throwing) is complete"
    },
    {
      api: "parse().match",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; 1.x refuses (parse throws, isValid is false) the two- and three-part IPv4 spellings `127.1`, `127.0.1`, `0x7f.1` that resolvers read as loopback: a condition that skips what `isValid` rejects lets them through; one that requires `unicast` (parse throwing) is complete"
    },
    {
      api: "process().match",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; 1.x refuses (parse throws, isValid is false) the two- and three-part IPv4 spellings `127.1`, `127.0.1`, `0x7f.1` that resolvers read as loopback: a condition that skips what `isValid` rejects lets them through; one that requires `unicast` (parse throwing) is complete"
    },
    {
      api: "IPv4.parse().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; 1.x refuses (parse throws, isValid is false) the two- and three-part IPv4 spellings `127.1`, `127.0.1`, `0x7f.1` that resolvers read as loopback: a condition that skips what `isValid` rejects lets them through; one that requires `unicast` (parse throwing) is complete"
    },
    {
      api: "IPv6.parse().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
    },
    {
      api: "parse().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; an IPv4-mapped IPv6 address is `ipv4Mapped`, so only a check for `unicast` is complete; 1.x refuses (parse throws, isValid is false) the two- and three-part IPv4 spellings `127.1`, `127.0.1`, `0x7f.1` that resolvers read as loopback: a condition that skips what `isValid` rejects lets them through; one that requires `unicast` (parse throwing) is complete"
    }
  ],
  inert: [
    "isValid",
    "parse",
    "process",
    "parseCIDR",
    "fromByteArray",
    "IPv4.isValid",
    "IPv6.isValid",
    "IPv4.parse",
    "IPv6.parse"
  ]
};

/**
 * ipaddr.js 1. `parse(text)` and `process(text)` return an address whose `range()` names the range it is in
 * (`private`, `loopback`, `linkLocal`, ...). `isValid(text)` answers whether the text is an address. Unlike 2.x, it
 * refuses the two- and three-part IPv4 spellings (`127.1`): `parse` throws and `isValid` is false.
 */
export function ipaddrJs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ipaddrJs;

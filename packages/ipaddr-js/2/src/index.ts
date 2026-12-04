import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ipaddr.js",
    ecosystem: "npm",
    modules: [
      "ipaddr.js"
    ],
    modeledFor: "2.x"
  },
  checks: [
    {
      api: "process().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
    },
    {
      api: "subnetMatch",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
    },
    {
      api: "parse().match",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
    },
    {
      api: "process().match",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
    },
    {
      api: "IPv4.parse().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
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
      note: "checks an address literal, not what a host name resolves to; an IPv4-mapped IPv6 address is `ipv4Mapped`, so only a check for `unicast` is complete"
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
 * ipaddr.js. `parse(text)` and `process(text)` return an address whose `range()` names the range it is in
 * (`private`, `loopback`, `linkLocal`, ...). `isValid(text)` answers whether the text is an address.
 */
export function ipaddrJs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ipaddrJs;

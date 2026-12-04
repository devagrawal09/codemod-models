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
      api: "parse().range",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to"
    },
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
    }
  ],
  inert: [
    "isValid",
    "parse",
    "process",
    "parseCIDR",
    "fromByteArray"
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

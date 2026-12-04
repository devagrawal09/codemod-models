import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ip",
    ecosystem: "npm",
    modules: [
      "ip"
    ],
    modeledFor: "2.x"
  },
  checks: [
    {
      api: "isPrivate",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; versions before 2.0.1 misread some spellings"
    },
    {
      api: "isPublic",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; versions before 2.0.1 misread some spellings"
    },
    {
      api: "isLoopback",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; versions before 2.0.1 misread some spellings"
    },
    {
      api: "cidrSubnet().contains",
      for: [
        "url"
      ],
      note: "checks an address literal, not what a host name resolves to; versions before 2.0.1 misread some spellings"
    }
  ],
  inert: [
    "address",
    "isV4Format",
    "isV6Format",
    "toBuffer",
    "toString"
  ]
};

/**
 * ip. `isPrivate(address)`, `isPublic(address)` and `isLoopback(address)` answer which kind an address is.
 * Versions before 2.0.1 misread some address spellings.
 */
export function ip() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ip;

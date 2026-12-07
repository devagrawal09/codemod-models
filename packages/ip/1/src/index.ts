import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ip",
    ecosystem: "npm",
    modules: [
      "ip"
    ],
    modeledFor: "1.x"
  },
  inert: [
    "address",
    "isV4Format",
    "isV6Format",
    "toBuffer",
    "toString",
    "isPrivate",
    "isPublic",
    "isLoopback",
    "cidrSubnet",
    "cidrSubnet().contains"
  ]
};

/**
 * ip 1.1.9. `isPrivate(address)`, `isPublic(address)`, `isLoopback(address)` and `cidrSubnet(cidr).contains(address)`
 * answer which kind an address is, but read `127.1`, `012.1.2.3`, `2130706433`, `0.0.0.0` and `::fFFf:127.0.0.1`
 * as public or outside the range. A condition on them does not guard a URL sink.
 */
export function ip() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ip;

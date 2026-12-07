import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "asn1.js",
    ecosystem: "npm",
    modules: [
      "asn1.js"
    ],
    modeledFor: "5.x"
  },
  none: "ASN.1 structure encoding and decoding: no key or signature operation of its own",
  inert: [
    "define",
    "define().decode",
    "define().encode",
    "bignum",
    "default.define"
  ]
};

/**
 * asn1.js. `asn1.define(name, body)` describes an ASN.1 structure that can be encoded and decoded.
 * It holds no key and signs nothing: what the decoded structures mean is for the code that uses them.
 */
export function asn1Js() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default asn1Js;

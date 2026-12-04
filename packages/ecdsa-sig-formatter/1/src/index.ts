import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ecdsa-sig-formatter",
    ecosystem: "npm",
    modules: [
      "ecdsa-sig-formatter"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "derToJose",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          from: 1,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    },
    {
      api: "joseToDer",
      operation: "other",
      function: "signature",
      algorithm: [
        {
          from: 1,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    }
  ]
};

/**
 * ecdsa-sig-formatter. `derToJose(signature, alg)` and `joseToDer(signature, alg)` convert an ECDSA signature
 * between its DER and JOSE encodings. `alg` is `ES256`, `ES384` or `ES512`.
 */
export function ecdsaSigFormatter() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ecdsaSigFormatter;

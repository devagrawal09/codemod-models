import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "jwa",
    ecosystem: "npm",
    modules: [
      "jwa"
    ],
    modeledFor: "2.x"
  },
  crypto: [
    {
      api: "default",
      operation: "other",
      function: "signature",
      protocol: "JWA",
      algorithm: [
        {
          from: 0,
          names: "jwa"
        }
      ],
      note: "the algorithm name is not a literal in reach"
    },
    {
      api: "default().sign",
      operation: "sign",
      function: "signature",
      protocol: "JWA",
      algorithm: [
        {
          fromMaker: true
        }
      ]
    },
    {
      api: "default().verify",
      operation: "verify",
      function: "signature",
      protocol: "JWA",
      algorithm: [
        {
          fromMaker: true
        }
      ]
    }
  ]
};

/**
 * jwa. `jwa(algorithm)` returns the `sign` and `verify` functions of one JSON Web Algorithm.
 */
export function jwa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jwa;

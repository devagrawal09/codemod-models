import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "jws",
    ecosystem: "npm",
    modules: [
      "jws"
    ],
    modeledFor: "4.x"
  },
  crypto: [
    {
      api: "sign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 0,
            option: [
              "header",
              "alg"
            ]
          },
          names: "jwa"
        }
      ],
      payload: {
        arg: 0,
        option: "payload"
      },
      note: "no header.alg literal at the call; jws has no default alg (jwa throws on a missing one)"
    },
    {
      api: "createSign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 0,
            option: [
              "header",
              "alg"
            ]
          },
          names: "jwa"
        }
      ],
      payload: {
        arg: 0,
        option: "payload"
      },
      note: "no header.alg literal at the call; jws has no default alg (jwa throws on a missing one)"
    },
    {
      api: "verify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: 1,
          names: "jwa"
        }
      ],
      key: 2,
      note: "the algorithm argument is not a literal in reach; it is required (jws throws MISSING_ALGORITHM without it)"
    },
    {
      api: "createVerify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: "jwa"
        }
      ],
      note: "no algorithm literal at the call; it may be piped in later, and verifying without one fails (no default)"
    },
    {
      api: "decode",
      operation: "other",
      scope: "symmetric",
      note: "decode does no cryptography"
    },
    {
      api: "isValid",
      operation: "other",
      scope: "symmetric",
      note: "checks the shape of a token only"
    }
  ],
  inert: [
    "ALGORITHMS"
  ]
};

/**
 * jws. `jws.sign({ header: { alg }, payload, privateKey })` signs and `jws.verify(signature, algorithm, key)`
 * verifies. The algorithm is the `alg` of the header, or the `algorithm` argument; there is no default.
 */
export function jws() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jws;

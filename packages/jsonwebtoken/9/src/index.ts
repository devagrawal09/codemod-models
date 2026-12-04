import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "jsonwebtoken",
    ecosystem: "npm",
    modules: [
      "jsonwebtoken"
    ],
    modeledFor: "9.x"
  },
  guards: [
    {
      api: "verify",
      as: "check",
      proves: "authentication",
      note: "throws, or calls back with an error, on an invalid token"
    }
  ],
  crypto: [
    {
      api: "sign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          from: {
            arg: 2,
            option: [
              "header",
              "alg"
            ]
          },
          names: "jwa"
        },
        {
          from: {
            arg: 2,
            option: "algorithm"
          },
          names: "jwa"
        }
      ],
      payload: 0,
      note: "no algorithm option: jsonwebtoken signs with HS256 (symmetric), and rejects an asymmetric key without `algorithm`"
    },
    {
      api: "verify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          from: {
            arg: 2,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        },
        {
          fromKey: true
        }
      ],
      key: 1,
      note: "no algorithms option: the key's type picks the allow-list (HS* for a secret, RS*/PS* for RSA, ES* for EC)"
    },
    {
      api: "decode",
      operation: "other",
      scope: "symmetric",
      note: "decode does no cryptography"
    }
  ],
  inert: [
    "JsonWebTokenError",
    "TokenExpiredError",
    "NotBeforeError"
  ]
};

/**
 * jsonwebtoken. `verify(token, secretOrPublicKey, options)` throws (or calls back with an error) on an invalid
 * token. `decode(token)` only reads it. `sign(payload, key, { algorithm })` signs; without `algorithm` the
 * library's default applies.
 */
export function jsonwebtoken() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jsonwebtoken;

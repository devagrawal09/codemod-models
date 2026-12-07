import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "jose",
    ecosystem: "npm",
    modules: [
      "jose"
    ],
    modeledFor: "6.x"
  },
  guards: [
    {
      api: "jwtVerify",
      as: "check",
      proves: "authentication",
      note: "throws on an invalid token"
    },
    {
      api: "compactVerify",
      as: "check",
      proves: "authentication",
      note: "throws on an invalid token"
    },
    {
      api: "flattenedVerify",
      as: "check",
      proves: "authentication",
      note: "throws on an invalid token"
    },
    {
      api: "generalVerify",
      as: "check",
      proves: "authentication",
      note: "throws on an invalid token"
    },
    {
      api: "jwtDecrypt",
      as: "check",
      proves: "authentication",
      note: "throws on an invalid token"
    }
  ],
  crypto: [
    {
      api: "SignJWT",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no setProtectedHeader({ alg }) in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "CompactSign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JOSE",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no setProtectedHeader({ alg }) in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "FlattenedSign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JOSE",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no setProtectedHeader({ alg }) in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "GeneralSign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JOSE",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no setProtectedHeader({ alg }) in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "EncryptJWT",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWT",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no `alg` in a header set in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "CompactEncrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no `alg` in a header set in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "FlattenedEncrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        },
        {
          from: {
            chain: "setSharedUnprotectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        },
        {
          from: {
            chain: "setUnprotectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no `alg` in a header set in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "GeneralEncrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [
        {
          from: {
            chain: "setProtectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        },
        {
          from: {
            chain: "setSharedUnprotectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        },
        {
          from: {
            chain: "setUnprotectedHeader",
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no `alg` in a header set in the same expression: the algorithm is set elsewhere"
    },
    {
      api: "jwtVerify",
      operation: "jwt-verify",
      verification: "rejects",
      function: "signature",
      protocol: "JWT",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no `algorithms` allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "compactVerify",
      operation: "jwt-verify",
      verification: "rejects",
      function: "signature",
      protocol: "JOSE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no `algorithms` allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "flattenedVerify",
      operation: "jwt-verify",
      verification: "rejects",
      function: "signature",
      protocol: "JOSE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no `algorithms` allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "generalVerify",
      operation: "jwt-verify",
      verification: "rejects",
      function: "signature",
      protocol: "JOSE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "algorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no `algorithms` allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "jwtDecrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "keyManagementAlgorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no key management allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "compactDecrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "keyManagementAlgorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no key management allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "flattenedDecrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "keyManagementAlgorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no key management allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "generalDecrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      payload: 0,
      key: 1,
      algorithm: [
        {
          from: {
            arg: 2,
            option: "keyManagementAlgorithms"
          },
          names: "jwa",
          list: true
        }
      ],
      note: "no key management allow-list: the token header and the key decide the algorithm"
    },
    {
      api: "importSPKI",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          from: 1,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    },
    {
      api: "importPKCS8",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          from: 1,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    },
    {
      api: "importX509",
      operation: "key-import",
      function: "other",
      algorithm: [
        {
          from: 1,
          names: "jwa"
        }
      ],
      note: "the alg argument is not a literal in reach"
    },
    {
      api: "importJWK",
      operation: "key-import",
      function: "other",
      key: 0,
      algorithm: [
        {
          from: 1,
          names: "jwa"
        },
        {
          from: {
            arg: 0,
            option: "alg"
          },
          names: "jwa"
        }
      ],
      note: "no alg argument and no `alg` member in the JWK: the key material decides"
    },
    {
      api: "generateKeyPair",
      operation: "keygen",
      function: "other",
      keyResult: { asymmetric: true, members: ["publicKey", "privateKey"] },
      algorithm: [
        {
          from: 0,
          names: "jwa"
        },
        {
          absent: [{ arg: 1, option: "modulusLength" }],
          default: { family: "RSA", algorithm: "RSA key pair", key_bits: 2048, function: "other" },
          note: "an RSA alg and no modulusLength: 2048 (jose 6.2.19 dist/webapi/key/generate_key_pair.js:5-8,25)"
        },
        {
          absent: [{ arg: 1, option: "crv" }],
          default: { family: "ECDH", algorithm: "ECDH-ES", parameters: "P-256", key_bits: 256, function: "key_exchange" },
          note: "ECDH-ES and no crv: P-256 (generate_key_pair.js:15; resolve is set for ECDH-ES*)"
        }
      ],
      keySize: {
        arg: 1,
        option: "modulusLength"
      },
      curve: {
        arg: 1,
        option: "crv"
      },
      note: "the alg argument is not a literal in reach. ES256/384/512 and Ed25519 fix the curve from the alg; only ECDH-ES* takes the P-256 crv default, and only RSA algs take modulusLength 2048"
    },
    {
      api: "generateSecret",
      operation: "keygen",
      scope: "symmetric"
    },
    {
      api: "createRemoteJWKSet",
      operation: "key-import",
      function: "signature",
      protocol: "JWKS",
      note: "the key set is data: its key types and sizes are not in code"
    },
    {
      api: "createLocalJWKSet",
      operation: "key-import",
      function: "signature",
      protocol: "JWKS",
      note: "the key set is data: its key types and sizes are not in code"
    },
    {
      api: "EmbeddedJWK",
      operation: "key-import",
      function: "signature",
      protocol: "JWKS",
      note: "the key set is data: its key types and sizes are not in code"
    },
    {
      api: "exportJWK",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the key passed in decides the algorithm"
    },
    {
      api: "exportSPKI",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the key passed in decides the algorithm"
    },
    {
      api: "exportPKCS8",
      operation: "key-export",
      function: "other",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: 0,
      note: "the key passed in decides the algorithm"
    },
    {
      api: "calculateJwkThumbprint",
      operation: "other",
      function: "other",
      key: 0,
      note: "hashes the canonical JWK members (RFC 7638); the digest argument defaults to SHA-256, independently of the key's algorithm"
    },
    {
      api: "calculateJwkThumbprintUri",
      operation: "other",
      function: "other",
      key: 0,
      note: "formats a JWK thumbprint as a URI (RFC 9278); the digest argument defaults to SHA-256, independently of the key's algorithm"
    },
    {
      api: "decodeJwt",
      operation: "other",
      scope: "symmetric",
      note: "reads or builds a token without public-key cryptography"
    },
    {
      api: "decodeProtectedHeader",
      operation: "other",
      scope: "symmetric",
      note: "reads or builds a token without public-key cryptography"
    },
    {
      api: "UnsecuredJWT",
      operation: "other",
      scope: "symmetric",
      note: "reads or builds a token without public-key cryptography"
    },
    {
      api: "UnsecuredJWT.decode",
      operation: "other",
      scope: "symmetric",
      note: "reads or builds a token without public-key cryptography"
    }
  ],
  inert: [
    "errors",
    "base64url.encode",
    "base64url.decode"
  ]
};

/**
 * jose. `jwtVerify(token, key, options)` and the other verify and decrypt calls throw on an invalid token.
 * `decodeJwt` and `decodeProtectedHeader` only read a token: they verify nothing.
 * The algorithm of a signing call is the `alg` of `setProtectedHeader`; a verifying call takes an `algorithms` allow-list.
 */
export function jose() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jose;

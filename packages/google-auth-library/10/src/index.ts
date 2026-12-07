import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "google-auth-library",
    ecosystem: "npm",
    modules: [
      "google-auth-library"
    ],
    modeledFor: "10.x"
  },
  types: {
    "OAuth2Client()": [
      "OAuth2Client"
    ],
    "JWT()": [
      "JWT"
    ],
    "GoogleAuth()": [
      "GoogleAuth"
    ]
  },
  crypto: [
    {
      api: "JWT",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          protocol: {
            family: "RSA",
            algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
            key_bits: null,
            function: "signature"
          },
          why: "Google service-account assertions are RS256 by Google's protocol (set by the library, not in this repository's code)"
        }
      ]
    },
    {
      api: "JWTAccess",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          protocol: {
            family: "RSA",
            algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
            key_bits: null,
            function: "signature"
          },
          why: "self-signed service-account access tokens: the library sets `alg: RS256`"
        }
      ]
    },
    {
      api: "GoogleToken",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          protocol: {
            family: "RSA",
            algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
            key_bits: null,
            function: "signature"
          },
          why: "the OAuth JWT-bearer assertion is signed with `alg: RS256` by the library (gtoken)"
        }
      ]
    },
    {
      api: "GdchClient",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA P-256 with SHA-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          },
          why: "Google Distributed Cloud Hosted service-account assertions: the library sets `alg: ES256`"
        }
      ]
    },
    {
      api: "GoogleAuth().sign",
      operation: "sign",
      function: "signature",
      algorithm: [
        {
          protocol: {
            family: "RSA",
            algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
            key_bits: null,
            function: "signature"
          },
          why: "signed with the service account's RSA key, locally or through the IAM signBlob API"
        }
      ]
    },
    {
      api: "OAuth2Client().verifyIdToken",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      note: "the token's header picks RS256 or ES256 from Google's published keys: not fixed in this repository's code"
    },
    {
      api: "OAuth2Client().verifySignedJwtWithCertsAsync",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      note: "the token's header and the certificates passed in decide"
    }
  ],
  guards: [
    {
      api: "OAuth2Client().verifyIdToken",
      as: "check",
      proves: "authentication",
      note: "rejects (throws) on a bad signature, a missing or expired `exp`, a wrong issuer, or a wrong audience when `audience` is given"
    }
  ],
  inert: [
    "GoogleAuth",
    "OAuth2Client",
    "GoogleAuth().getClient",
    "GoogleAuth().getAccessToken",
    "OAuth2Client().getToken",
    "OAuth2Client().generateAuthUrl",
    "OAuth2Client().setCredentials",
    "JWT().authorize",
    "Compute",
    "IdTokenClient",
    "Impersonated"
  ]
};

/**
 * google-auth-library 10. `new JWT({ email, key })` signs service-account assertions, and
 * `OAuth2Client.verifyIdToken()` checks a Google ID token against Google's certificates.
 * Both are RS256 by Google's protocol; the key size is not in code.
 */
export function googleAuthLibrary() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleAuthLibrary;

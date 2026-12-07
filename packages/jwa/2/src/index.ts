import type { AssetTable, LibrarySecurity } from "@codemod-models/security-facts-1";

// This factory accepts a subset of JOSE's registered names. In particular it does not
// implement any JWE algorithms, EdDSA or ES256K.
const ALGORITHMS: AssetTable = { none: "symmetric" };
for (const [hash, curve] of [[256, 256], [384, 384], [512, 521]]) {
  ALGORITHMS[`HS${hash}`] = "symmetric";
  ALGORITHMS[`RS${hash}`] = { family: "RSA", algorithm: `RSASSA-PKCS1-v1_5 with SHA-${hash}`, key_bits: null, function: "signature" };
  ALGORITHMS[`PS${hash}`] = { family: "RSA", algorithm: `RSASSA-PSS with SHA-${hash}`, key_bits: null, function: "signature" };
  ALGORITHMS[`ES${hash}`] = { family: "ECDSA", algorithm: `ECDSA P-${curve} with SHA-${hash}`, parameters: `P-${curve}`, key_bits: curve, function: "signature" };
}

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
          names: ALGORITHMS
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

import type { AssetTable, LibrarySecurity } from "@codemod-models/security-facts-1";

// Only these JOSE labels have component widths in param-bytes-for-alg.js.
const FORMATS: AssetTable = {
  ES256: { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" },
  ES384: { family: "ECDSA", algorithm: "ECDSA P-384 with SHA-384", parameters: "P-384", key_bits: 384, function: "signature" },
  ES512: { family: "ECDSA", algorithm: "ECDSA P-521 with SHA-512", parameters: "P-521", key_bits: 521, function: "signature" },
};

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
          names: FORMATS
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
          names: FORMATS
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

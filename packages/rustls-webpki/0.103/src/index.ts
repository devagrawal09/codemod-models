import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "webpki",
  "kind": "pki",
  "note": "rustls-webpki X.509 path validation: the certificates and their keys carry the signature algorithms",
  "constants": [
    {
      "pattern": "ML_DSA_44",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-44",
        "parameters": "ML-DSA-44",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "ML_DSA_65",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-65",
        "parameters": "ML-DSA-65",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "ML_DSA_87",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-87",
        "parameters": "ML-DSA-87",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "ED25519",
      "asset": {
        "family": "EdDSA",
        "algorithm": "Ed25519",
        "parameters": "Ed25519",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P256_SHA256",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-256 with SHA-256",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P256_SHA384",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-256 with SHA-384",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P256_SHA512",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-256 with SHA-512",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P384_SHA256",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-384 with SHA-256",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P384_SHA384",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-384 with SHA-384",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P384_SHA512",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-384 with SHA-512",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P521_SHA256",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-521 with SHA-256",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P521_SHA384",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-521 with SHA-384",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "signature"
      }
    },
    {
      "pattern": "ECDSA_P521_SHA512",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-521 with SHA-512",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PKCS1_2048_8192_SHA256",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-256",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PKCS1_2048_8192_SHA384",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-384",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PKCS1_2048_8192_SHA512",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-512",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PKCS1_3072_8192_SHA384",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-384",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 3072 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PSS_2048_8192_SHA256",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PSS with SHA-256",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PSS_2048_8192_SHA384",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PSS with SHA-384",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PSS_2048_8192_SHA512",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PSS with SHA-512",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
    }
  ]
};

const END_ENTITY: CryptoOp[] = ["EndEntityCert().verify_signature", "EndEntityCert::verify_signature"].map((api) => ({
  api, operation: "verify", function: "signature", protocol: "X.509",
  note: "Verifies a message signature with the certificate's public key and the requested algorithm; does not validate the certificate chain.",
}));

/**
 * rustls-webpki (`webpki` in paths): X.509 certificate path validation. A `SignatureVerificationAlgorithm` constant next to the call names the algorithm; otherwise the certificates carry it.
 *
 * ```ts
 * const crates = [...rustlsWebpki().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rustlsWebpki() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "rustls-webpki", ecosystem: "crates", modules: ["webpki"], modeledFor: "0.103.x" }, rust: RUST, crypto: END_ENTITY }],
  };
}

export default rustlsWebpki;

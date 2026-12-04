import type { LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts: what a call into it fixes, as written in its documentation. */
const RUST: RustCrate = {
  "crate": "aws_lc_rs",
  "kind": "multi",
  "note": "aws-lc-rs: the algorithm constant passed to the call decides",
  "notPublicKey": "(^|::)(digest|hmac|aead|cipher|rand|pbkdf2|hkdf|kdf|constant_time|error|test|io)(::|$)",
  "constants": [
    {
      "pattern": "ED25519|Ed25519",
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
      "pattern": "ECDSA_P256K1_SHA256",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA secp256k1 with SHA-256",
        "parameters": "secp256k1",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PKCS1_1024_8192_SHA1",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-1",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 1024 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PKCS1_1024_8192_SHA256",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-256",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 1024 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PKCS1_1024_8192_SHA512",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-512",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 1024 to 8192 bits: the key decides"
    },
    {
      "pattern": "RSA_PKCS1_2048_8192_SHA1",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-1",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the constant accepts moduli from 2048 to 8192 bits: the key decides"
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
    },
    {
      "pattern": "RSA_PKCS1_SHA256",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-256",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PSS_SHA256",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PSS with SHA-256",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PKCS1_SHA384",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-384",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PSS_SHA384",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PSS with SHA-384",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PKCS1_SHA512",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-512",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "RSA_PSS_SHA512",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PSS with SHA-512",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "X25519",
      "asset": {
        "family": "X25519",
        "algorithm": "X25519",
        "parameters": "X25519",
        "key_bits": 256,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "ECDH_P256",
      "asset": {
        "family": "ECDH",
        "algorithm": "ECDH P-256",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "ECDH_P384",
      "asset": {
        "family": "ECDH",
        "algorithm": "ECDH P-384",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "ECDH_P521",
      "asset": {
        "family": "ECDH",
        "algorithm": "ECDH P-521",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "ML_KEM_512",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-512",
        "parameters": "ML-KEM-512",
        "key_bits": null,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "ML_KEM_768",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-768",
        "parameters": "ML-KEM-768",
        "key_bits": null,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "ML_KEM_1024",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-1024",
        "parameters": "ML-KEM-1024",
        "key_bits": null,
        "function": "key_exchange"
      }
    }
  ]
};

/**
 * aws-lc-rs: ring-compatible signatures and key agreement on AWS-LC, plus ML-KEM. The algorithm constant at the call decides.
 *
 * ```ts
 * const crates = [...awsLcRs().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function awsLcRs() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "aws-lc-rs", ecosystem: "crates", modules: ["aws_lc_rs"], modeledFor: "1.x" }, rust: RUST }],
  };
}

export default awsLcRs;

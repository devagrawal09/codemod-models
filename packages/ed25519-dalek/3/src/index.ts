import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts for the Rust pass: every key, signature and trait of the crate is Ed25519. */
const RUST: RustCrate = {
  "crate": "ed25519_dalek",
  "kind": "fixed",
  "asset": {
    "family": "EdDSA",
    "algorithm": "Ed25519",
    "parameters": "Ed25519",
    "key_bits": 256,
    "function": "signature"
  },
  "note": "ed25519-dalek: Ed25519 only (Ed25519ph and Ed25519ctx through the prehashed and context APIs)",
  "notPublicKey": "(^|::)(Sha512|Digest|rand_core|SignatureError)(::|$)",
  "traits": [
    "Signer",
    "Verifier",
    "DigestSigner",
    "DigestVerifier",
    "MultipartSigner",
    "MultipartVerifier"
  ]
};

/** The crate's calls, by Rust path (`Type::fn`, `Type().method` for a method of a value). Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  {
    "api": "SigningKey::generate",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "takes a `CryptoRng` (`rand_core` feature)"
  },
  {
    "api": "SigningKey::from_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "SigningKey::from_keypair_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "SigningKey::from_pkcs8_der",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "`pkcs8` feature (`DecodePrivateKey`)"
  },
  {
    "api": "SigningKey::from_pkcs8_pem",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "`pem` feature"
  },
  {
    "api": "SigningKey().sign",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "the `Signer` trait (re-exported as `ed25519_dalek::Signer`)"
  },
  {
    "api": "SigningKey().sign_prehashed",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "Ed25519ph (`digest` feature)"
  },
  {
    "api": "SigningKey().verifying_key",
    "operation": "key-export",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "VerifyingKey::from_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "VerifyingKey::from_public_key_der",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "`pkcs8` feature (`DecodePublicKey`)"
  },
  {
    "api": "VerifyingKey().verify",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "the `Verifier` trait"
  },
  {
    "api": "VerifyingKey().verify_strict",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0
  },
  {
    "api": "VerifyingKey().verify_prehashed",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "Ed25519ph (`digest` feature)"
  },
  {
    "api": "verify_batch",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "`batch` feature"
  },
  {
    "api": "Keypair::generate",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "ed25519-dalek 1.x name (2.0.0 renamed `Keypair` to `SigningKey` and `PublicKey` to `VerifyingKey`, CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  },
  {
    "api": "Keypair::from_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "ed25519-dalek 1.x name (2.0.0 renamed `Keypair` to `SigningKey` and `PublicKey` to `VerifyingKey`, CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  },
  {
    "api": "Keypair().sign",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "ed25519-dalek 1.x name (2.0.0 renamed `Keypair` to `SigningKey` and `PublicKey` to `VerifyingKey`, CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  },
  {
    "api": "PublicKey::from_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "ed25519-dalek 1.x name (2.0.0 renamed `Keypair` to `SigningKey` and `PublicKey` to `VerifyingKey`, CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  },
  {
    "api": "PublicKey().verify",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "ed25519-dalek 1.x name (2.0.0 renamed `Keypair` to `SigningKey` and `PublicKey` to `VerifyingKey`, CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  },
  {
    "api": "PublicKey().verify_strict",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "ed25519-dalek 1.x name (2.0.0 renamed `Keypair` to `SigningKey` and `PublicKey` to `VerifyingKey`, CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  },
  {
    "api": "ExpandedSecretKey().sign",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed25519",
          "parameters": "Ed25519",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "ed25519-dalek 1.x: public by default; 2.0.0 moved it behind the `hazmat` feature (CHANGELOG.md); taken from the changelog, not verified against 1.x source"
  }
];

/**
 * ed25519-dalek: Ed25519 signing and verifying keys. The crate fixes the algorithm.
 *
 * ```ts
 * const crates = [...ed25519Dalek().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function ed25519Dalek() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: {name: "ed25519-dalek",ecosystem: "crates",modules: ["ed25519_dalek"],modeledFor: "3.x"}, rust: RUST, crypto: CRYPTO }],
  };
}

export default ed25519Dalek;

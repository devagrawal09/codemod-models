import type { CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The crate's crypto facts for the Rust pass: one curve, P-256; `ecdsa::*` is ECDSA, `ecdh::*` is ECDH, `SecretKey` / `PublicKey` are either. */
const RUST: RustCrate = {
  "crate": "p256",
  "kind": "curve",
  "asset": {
    "family": "EC",
    "algorithm": "P-256",
    "parameters": "P-256",
    "key_bits": 256
  },
  "note": "p256: NIST P-256 for ECDSA (`ecdsa` module, SHA-256) or ECDH (`ecdh` module)",
  "returns": {
    "ecdh::EphemeralSecret::diffie_hellman": { "type": "ecdh::SharedSecret" }
  },
  "notPublicKey": "(^|::)(hash2curve|test_vectors|U256|U32|FieldBytes|Scalar|NonZeroScalar|BlindedScalar|AffinePoint|ProjectivePoint|CompressedPoint)(::|$)",
  "traits": [
    "Signer",
    "Verifier",
    "DigestSigner",
    "DigestVerifier",
    "PrehashSigner",
    "PrehashVerifier",
    "RandomizedSigner"
  ]
};

/** SEC1 exports an existing public key, not a signature or a key agreement. `PublicKey` does not fix the key's role. */
const SEC1_EXPORT: CryptoOp[] = ["ecdsa::VerifyingKey", "PublicKey"].flatMap((receiver) =>
  ["to_sec1_point", "to_sec1_bytes"].map((method): CryptoOp => ({
    api: `${receiver}().${method}`,
    operation: "key-export",
    ...(receiver === "ecdsa::VerifyingKey" ? { function: "signature" as const } : {}),
    note: "SEC1 point or octet encoding of an existing public key; no private key, signature or shared secret is produced.",
  })));

/** The crate's calls, by Rust path. The Rust pass consumes typed receiver facts and documents path operations here. */
const CRYPTO: CryptoOp[] = [
  ...SEC1_EXPORT,
  {
    api: "ecdsa::VerifyingKey::from",
    rustArgType: { arg: 0, type: "ecdsa::SigningKey" },
    operation: "key-export",
    function: "signature",
    note: "ecdsa 0.17 signing.rs implements From<SigningKey<C>> and From<&SigningKey<C>> by exposing the signing key's verifying key. Other From overloads are not this operation.",
  },
  {
    api: "ecdsa::SigningKey().to_bytes",
    operation: "key-export",
    function: "signature",
    note: "Serializes the existing signing scalar as fixed-width big-endian bytes.",
  },
  {
    api: "ecdsa::Signature().to_der",
    operation: "other",
    function: "signature",
    note: "ASN.1 DER encoding of an existing ECDSA signature; it neither signs nor exports a key.",
  },
  {
    api: "ecdh::SharedSecret().raw_secret_bytes",
    operation: "key-export",
    function: "key_exchange",
    note: "Exposes the existing raw shared secret, not a new agreement. Use a KDF before using it as key material.",
  },
  {
    "api": "ecdsa::SigningKey::generate",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "`Generate` trait (`getrandom` feature)"
  },
  {
    "api": "ecdsa::SigningKey::from_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "ecdsa::SigningKey::from_pkcs8_der",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "`pkcs8` feature"
  },
  {
    "api": "ecdsa::SigningKey().sign",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "the `Signer` trait (`p256::ecdsa::signature::Signer`)"
  },
  {
    "api": "ecdsa::SigningKey().verifying_key",
    "operation": "key-export",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "ecdsa::VerifyingKey::from_sec1_bytes",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "ecdsa::VerifyingKey().verify",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "payload": 0,
    "note": "the `Verifier` trait"
  },
  {
    "api": "ecdh::EphemeralSecret::generate",
    "operation": "keygen",
    "function": "key_exchange",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDH",
          "algorithm": "ECDH P-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "key_exchange"
        }
      }
    ],
    "note": "`ecdh` feature (not default)"
  },
  {
    "api": "ecdh::EphemeralSecret().diffie_hellman",
    "operation": "key-agreement",
    "function": "key_exchange",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDH",
          "algorithm": "ECDH P-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "key_exchange"
        }
      }
    ]
  },
  {
    "api": "ecdh::diffie_hellman",
    "operation": "key-agreement",
    "function": "key_exchange",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDH",
          "algorithm": "ECDH P-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "key_exchange"
        }
      }
    ],
    "note": "re-export of `elliptic_curve::ecdh::diffie_hellman`"
  },
  {
    "api": "SecretKey::generate",
    "operation": "keygen",
    "note": "P-256; ECDSA or ECDH is decided by what the key becomes"
  },
  {
    "api": "PublicKey::from_sec1_bytes",
    "operation": "key-import",
    "note": "P-256; ECDSA or ECDH is decided by its use"
  },
  {
    "api": "ecdsa::SigningKey::random",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        }
      }
    ],
    "note": "p256 0.13 name (`random(&mut rng)`; 0.14 adds the `Generate` trait, CHANGELOG.md). Not verified against 0.13 source: the 0.14 changelog does not list the 0.13 names"
  },
  {
    "api": "ecdh::EphemeralSecret::random",
    "operation": "keygen",
    "function": "key_exchange",
    "algorithm": [
      {
        "fixed": {
          "family": "ECDH",
          "algorithm": "ECDH P-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "key_exchange"
        }
      }
    ],
    "note": "p256 0.13 name (`random(&mut rng)`; 0.14 adds the `Generate` trait, CHANGELOG.md). Not verified against 0.13 source: the 0.14 changelog does not list the 0.13 names"
  },
  {
    "api": "SecretKey::random",
    "operation": "keygen",
    "note": "p256 0.13 name (`random(&mut rng)`; 0.14 adds the `Generate` trait, CHANGELOG.md). Not verified against 0.13 source: the 0.14 changelog does not list the 0.13 names"
  }
];

/**
 * p256: NIST P-256 ECDSA and ECDH. The crate fixes the curve; the module (ecdsa or ecdh) fixes the use.
 *
 * ```ts
 * const crates = [...p256().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function p256() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: {name: "p256",ecosystem: "crates",modules: ["p256"],modeledFor: "0.14.x"}, rust: RUST, crypto: CRYPTO }],
  };
}

export default p256;

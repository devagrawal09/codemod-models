import type { Asset, AssetTable, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** rcgen's `SignatureAlgorithm` constants (`sign_algo.rs`). */
const SIGNATURE_ALGORITHMS: AssetTable = {
  "PKCS_ED25519": {
    "family": "EdDSA",
    "algorithm": "Ed25519",
    "parameters": "Ed25519",
    "key_bits": 256,
    "function": "signature"
  },
  "PKCS_ECDSA_P256_SHA256": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-256 with SHA-256",
    "parameters": "P-256",
    "key_bits": 256,
    "function": "signature"
  },
  "PKCS_ECDSA_P384_SHA384": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-384 with SHA-384",
    "parameters": "P-384",
    "key_bits": 384,
    "function": "signature"
  },
  "PKCS_ECDSA_P521_SHA256": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-521 with SHA-256",
    "parameters": "P-521",
    "key_bits": 521,
    "function": "signature"
  },
  "PKCS_ECDSA_P521_SHA384": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-521 with SHA-384",
    "parameters": "P-521",
    "key_bits": 521,
    "function": "signature"
  },
  "PKCS_ECDSA_P521_SHA512": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-521 with SHA-512",
    "parameters": "P-521",
    "key_bits": 521,
    "function": "signature"
  },
  "PKCS_RSA_SHA256": {
    "family": "RSA",
    "algorithm": "RSA PKCS1 with SHA-256",
    "key_bits": null,
    "function": "signature"
  },
  "PKCS_RSA_SHA384": {
    "family": "RSA",
    "algorithm": "RSA PKCS1 with SHA-384",
    "key_bits": null,
    "function": "signature"
  },
  "PKCS_RSA_SHA512": {
    "family": "RSA",
    "algorithm": "RSA PKCS1 with SHA-512",
    "key_bits": null,
    "function": "signature"
  },
  "PKCS_ML_DSA_44": {
    "family": "ML-DSA",
    "algorithm": "ML-DSA-44",
    "parameters": "ML-DSA-44",
    "key_bits": null,
    "function": "signature"
  },
  "PKCS_ML_DSA_65": {
    "family": "ML-DSA",
    "algorithm": "ML-DSA-65",
    "parameters": "ML-DSA-65",
    "key_bits": null,
    "function": "signature"
  },
  "PKCS_ML_DSA_87": {
    "family": "ML-DSA",
    "algorithm": "ML-DSA-87",
    "parameters": "ML-DSA-87",
    "key_bits": null,
    "function": "signature"
  }
};

/** The crate's crypto facts for the Rust pass: the `PKCS_*` constant at the call decides; `KeyPair::generate()` and `generate_simple_self_signed` default to ECDSA P-256 before 0.14.11 and P-384 from it. */
const RUST: RustCrate = {
  "crate": "rcgen",
  "kind": "multi",
  "note": "rcgen: the signature algorithm constant (PKCS_*) passed to the call decides, or the key loaded",
  "notPublicKey": "(^|::)(DistinguishedName|DnType|DnValue|SanType|SerialNumber|KeyUsagePurpose|ExtendedKeyUsagePurpose|IsCa|BasicConstraints|CustomExtension|GeneralSubtree|NameConstraints|date_time_ymd|string|Ia5String|PrintableString|BmpString|TeletexString|UniversalString|Error)(::|$)",
  "constants": [
    {
      "pattern": "PKCS_ED25519",
      "asset": {
        "family": "EdDSA",
        "algorithm": "Ed25519",
        "parameters": "Ed25519",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "PKCS_ECDSA_P256_SHA256",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-256 with SHA-256",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "PKCS_ECDSA_P384_SHA384",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-384 with SHA-384",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "signature"
      }
    },
    {
      "pattern": "PKCS_ECDSA_P521_SHA256",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-521 with SHA-256",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "signature"
      },
      "note": "aws_lc_rs feature only"
    },
    {
      "pattern": "PKCS_ECDSA_P521_SHA384",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-521 with SHA-384",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "signature"
      },
      "note": "aws_lc_rs feature only"
    },
    {
      "pattern": "PKCS_ECDSA_P521_SHA512",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-521 with SHA-512",
        "parameters": "P-521",
        "key_bits": 521,
        "function": "signature"
      },
      "note": "aws_lc_rs feature only"
    },
    {
      "pattern": "PKCS_ML_DSA_44",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-44",
        "parameters": "ML-DSA-44",
        "key_bits": null,
        "function": "signature"
      },
      "note": "aws_lc_rs feature only"
    },
    {
      "pattern": "PKCS_ML_DSA_65",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-65",
        "parameters": "ML-DSA-65",
        "key_bits": null,
        "function": "signature"
      },
      "note": "aws_lc_rs feature only"
    },
    {
      "pattern": "PKCS_ML_DSA_87",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-87",
        "parameters": "ML-DSA-87",
        "key_bits": null,
        "function": "signature"
      },
      "note": "aws_lc_rs feature only"
    },
    {
      "pattern": "RsaKeySize::_2048",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1",
        "key_bits": 2048,
        "function": "signature"
      },
      "note": "generate_rsa_for (aws_lc_rs feature only)"
    },
    {
      "pattern": "RsaKeySize::_3072",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1",
        "key_bits": 3072,
        "function": "signature"
      },
      "note": "generate_rsa_for (aws_lc_rs feature only)"
    },
    {
      "pattern": "RsaKeySize::_4096",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1",
        "key_bits": 4096,
        "function": "signature"
      },
      "note": "generate_rsa_for (aws_lc_rs feature only)"
    },
    {
      "pattern": "PKCS_RSA_SHA256",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-256",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the key decides the modulus: generate_for makes RSA 2048 (aws_lc_rs feature only; the default ring backend cannot generate RSA keys)"
    },
    {
      "pattern": "PKCS_RSA_SHA384",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-384",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the key decides the modulus: generate_for makes RSA 2048 (aws_lc_rs feature only; the default ring backend cannot generate RSA keys)"
    },
    {
      "pattern": "PKCS_RSA_SHA512",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA PKCS1 with SHA-512",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the key decides the modulus: generate_for makes RSA 2048 (aws_lc_rs feature only; the default ring backend cannot generate RSA keys)"
    },
    {
      "pattern": "KeyPair::generate\\(\\s*\\)|(^|::|\\s)generate_simple_self_signed\\b",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-256 with SHA-256",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "signature"
      },
      "note": "the default before 0.14.11: KeyPair::generate() and generate_simple_self_signed make a PKCS_ECDSA_P256_SHA256 key in 0.13.0 to 0.14.10 (0.13.2 key_pair.rs:77-79, 0.14.10 key_pair.rs:85-87, lib.rs:128-134), and 0.12 generated it from CertificateParams::default().alg = PKCS_ECDSA_P256_SHA256 (0.12.1 lib.rs:106-110, 552, 1484-1492). This fact covers versions < 0.14.11"
    }
  ],
  "versions": "<0.14.11"
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  {
    "api": "KeyPair::generate",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "absent": [],
        "default": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        },
        "note": "KeyPair::generate() takes no algorithm: PKCS_ECDSA_P256_SHA256 before 0.14.11 (0.14.10 key_pair.rs:85-87); PKCS_ECDSA_P384_SHA384 from 0.14.11 (key_pair.rs:83-87)"
      }
    ],
    "note": "library default, not an option: PKCS_ECDSA_P256_SHA256 from 0.13.0 to 0.14.10 (0.14.10 key_pair.rs:85-87); PKCS_ECDSA_P384_SHA384 from 0.14.11 (key_pair.rs:83-87). The Rust pass reads rust.constants; this rule is the same fact"
  },
  {
    "api": "KeyPair::generate_for",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "from": 0,
        "names": SIGNATURE_ALGORITHMS
      }
    ],
    "note": "an RSA constant makes RSA 2048 with aws_lc_rs and fails with ring"
  },
  {
    "api": "KeyPair::generate_rsa_for",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "from": 0,
        "names": SIGNATURE_ALGORITHMS
      }
    ],
    "keySize": 1,
    "note": "RsaKeySize::_2048, _3072 or _4096 (aws_lc_rs feature only)"
  },
  {
    "api": "KeyPair::from_pem",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "KeyPair::try_from",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "KeyPair::from_pkcs8_pem_and_sign_algo",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "from": 1,
        "names": SIGNATURE_ALGORITHMS
      },
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "KeyPair::from_pkcs8_der_and_sign_algo",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "from": 1,
        "names": SIGNATURE_ALGORITHMS
      },
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "KeyPair::from_pem_and_sign_algo",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "from": 1,
        "names": SIGNATURE_ALGORITHMS
      },
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "KeyPair::from_der_and_sign_algo",
    "operation": "key-import",
    "function": "signature",
    "algorithm": [
      {
        "from": 1,
        "names": SIGNATURE_ALGORITHMS
      },
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "generate_simple_self_signed",
    "operation": "keygen",
    "function": "signature",
    "algorithm": [
      {
        "absent": [],
        "default": {
          "family": "ECDSA",
          "algorithm": "ECDSA P-256 with SHA-256",
          "parameters": "P-256",
          "key_bits": 256,
          "function": "signature"
        },
        "note": "generate_simple_self_signed calls KeyPair::generate() (lib.rs:128-134): ECDSA P-256 before 0.14.11, P-384 from 0.14.11"
      }
    ],
    "note": "library default: generates a KeyPair::generate() key and self-signs a certificate with it (lib.rs:128-134)"
  },
  {
    "api": "CertificateParams().self_signed",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the signing key's algorithm signs the certificate"
  },
  {
    "api": "CertificateParams().signed_by",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 1,
    "note": "the issuer's key signs (arg 1); arg 0 is the subject's public key. The issuer certificate is not validated"
  },
  {
    "api": "CertificateParams().serialize_request",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "a CSR signed by the subject key"
  },
  {
    "api": "CertificateSigningRequestParams().signed_by",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "CertificateRevocationListParams().signed_by",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "Certificate::from_params",
    "operation": "keygen",
    "note": "rcgen 0.12 and older: generates the key from CertificateParams.alg when key_pair is empty, and CertificateParams::default().alg is PKCS_ECDSA_P256_SHA256 (0.12.1 lib.rs:552, 1484-1492)"
  },
  {
    "api": "Certificate().serialize_der",
    "operation": "sign",
    "note": "rcgen 0.12 and older (docs/0.12-to-0.13.md): taken from the migration guide, not verified against 0.12 source. Each call issued (signed) a new certificate"
  },
  {
    "api": "Certificate().serialize_pem",
    "operation": "sign",
    "note": "rcgen 0.12 and older (docs/0.12-to-0.13.md): taken from the migration guide, not verified against 0.12 source"
  },
  {
    "api": "Certificate().serialize_der_with_signer",
    "operation": "sign",
    "note": "rcgen 0.12 and older (docs/0.12-to-0.13.md): taken from the migration guide, not verified against 0.12 source"
  },
  {
    "api": "Certificate().serialize_pem_with_signer",
    "operation": "sign",
    "note": "rcgen 0.12 and older (docs/0.12-to-0.13.md): taken from the migration guide, not verified against 0.12 source"
  },
  {
    "api": "Certificate().serialize_private_key_pem",
    "operation": "key-export",
    "note": "rcgen 0.12 and older (docs/0.12-to-0.13.md): taken from the migration guide, not verified against 0.12 source"
  },
  {
    "api": "Certificate().serialize_request_pem",
    "operation": "sign",
    "note": "rcgen 0.12 and older (docs/0.12-to-0.13.md): taken from the migration guide, not verified against 0.12 source"
  }
];

/**
 * rcgen: X.509 certificate, CSR and key generation. A signature algorithm constant decides; without one the key is ECDSA P-256 (P-384 from 0.14.11).
 *
 * ```ts
 * const crates = [...rcgen().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
const P384: Asset = { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" };

/** The same facts for 0.14.11 and later, whose `KeyPair::generate()` default is ECDSA P-384. */
const RUST_P384: RustCrate = {
  ...RUST,
  "versions": ">=0.14.11",
  "constants": (RUST.constants ?? []).map((constant) => constant.pattern.includes("generate_simple_self_signed") ? { ...constant, "asset": P384, "note": "0.14.11 (published 2026-12-04) changed the default to PKCS_ECDSA_P384_SHA384 (key_pair.rs:83-87). A Cargo.lock at 0.14.11 or later picks this fact" } : constant),
};

export function rcgen() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. Two facts: P-256 before 0.14.11, P-384 from it. The inventory picks by Cargo.lock. */
    security: (): LibrarySecurity[] => [
      { library: { name: "rcgen", ecosystem: "crates", modules: ["rcgen"], modeledFor: "<0.14.11" }, rust: RUST, crypto: CRYPTO },
      { library: { name: "rcgen", ecosystem: "crates", modules: ["rcgen"], modeledFor: ">=0.14.11" }, rust: RUST_P384, crypto: CRYPTO },
    ],
  };
}

export default rcgen;

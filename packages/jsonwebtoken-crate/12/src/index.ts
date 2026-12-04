import type { AssetTable, ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** The `Algorithm` enum (`algorithms.rs`): RS*, PS*, ES256, ES384, EdDSA (Ed25519); HS* are HMAC. */
const ALGORITHM: AssetTable = {
  "RS256": {
    "family": "RSA",
    "algorithm": "RSASSA-PKCS1-v1_5 with SHA-256",
    "key_bits": null,
    "function": "signature"
  },
  "RS384": {
    "family": "RSA",
    "algorithm": "RSASSA-PKCS1-v1_5 with SHA-384",
    "key_bits": null,
    "function": "signature"
  },
  "RS512": {
    "family": "RSA",
    "algorithm": "RSASSA-PKCS1-v1_5 with SHA-512",
    "key_bits": null,
    "function": "signature"
  },
  "PS256": {
    "family": "RSA",
    "algorithm": "RSASSA-PSS with SHA-256",
    "key_bits": null,
    "function": "signature"
  },
  "PS384": {
    "family": "RSA",
    "algorithm": "RSASSA-PSS with SHA-384",
    "key_bits": null,
    "function": "signature"
  },
  "PS512": {
    "family": "RSA",
    "algorithm": "RSASSA-PSS with SHA-512",
    "key_bits": null,
    "function": "signature"
  },
  "ES256": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-256 with SHA-256",
    "parameters": "P-256",
    "key_bits": 256,
    "function": "signature"
  },
  "ES384": {
    "family": "ECDSA",
    "algorithm": "ECDSA P-384 with SHA-384",
    "parameters": "P-384",
    "key_bits": 384,
    "function": "signature"
  },
  "EdDSA": {
    "family": "EdDSA",
    "algorithm": "Ed25519",
    "parameters": "Ed25519",
    "key_bits": 256,
    "function": "signature"
  },
  "HS256": "symmetric",
  "HS384": "symmetric",
  "HS512": "symmetric"
};

/** The crate's crypto facts for the Rust pass: an `Algorithm::*` next to the call decides; a key constructor names the key family; `Header::default()` / `Validation::default()` are HS256. */
const RUST: RustCrate = {
  "crate": "jsonwebtoken",
  "kind": "jwt",
  "note": "jsonwebtoken: the Algorithm of the Header (encode) or the Validation allow-list (decode) decides",
  "notPublicKey": "(^|::)(dangerous|decode_header|get_current_timestamp|errors|jwk|signature)(::|$)",
  "constants": [
    {
      "pattern": "Algorithm::RS256\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSASSA-PKCS1-v1_5 with SHA-256",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::RS384\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSASSA-PKCS1-v1_5 with SHA-384",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::RS512\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSASSA-PKCS1-v1_5 with SHA-512",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::PS256\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSASSA-PSS with SHA-256",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::PS384\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSASSA-PSS with SHA-384",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::PS512\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSASSA-PSS with SHA-512",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::ES256\\b",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-256 with SHA-256",
        "parameters": "P-256",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::ES384\\b",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA P-384 with SHA-384",
        "parameters": "P-384",
        "key_bits": 384,
        "function": "signature"
      }
    },
    {
      "pattern": "Algorithm::EdDSA\\b",
      "asset": {
        "family": "EdDSA",
        "algorithm": "Ed25519",
        "parameters": "Ed25519",
        "key_bits": 256,
        "function": "signature"
      },
      "note": "jsonwebtoken's EdDSA is Ed25519 only (crypto/aws_lc/eddsa.rs, crypto/rust_crypto/mod.rs)"
    },
    {
      "pattern": "Algorithm::HS256\\b",
      "asset": {
        "family": "HMAC",
        "algorithm": "HMAC with SHA-256",
        "key_bits": null,
        "function": "other"
      },
      "note": "symmetric (HMAC): outside a public-key inventory; RustCrate constants cannot say `symmetric`, so the asset names HMAC"
    },
    {
      "pattern": "Algorithm::HS384\\b",
      "asset": {
        "family": "HMAC",
        "algorithm": "HMAC with SHA-384",
        "key_bits": null,
        "function": "other"
      },
      "note": "symmetric (HMAC): outside a public-key inventory; RustCrate constants cannot say `symmetric`, so the asset names HMAC"
    },
    {
      "pattern": "Algorithm::HS512\\b",
      "asset": {
        "family": "HMAC",
        "algorithm": "HMAC with SHA-512",
        "key_bits": null,
        "function": "other"
      },
      "note": "symmetric (HMAC): outside a public-key inventory; RustCrate constants cannot say `symmetric`, so the asset names HMAC"
    },
    {
      "pattern": "(^|::)from_rsa_(pem|der|components|raw_components)\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA",
        "key_bits": null,
        "function": "signature"
      },
      "note": "an RSA key: RS256/384/512 or PS256/384/512 is chosen by the header or the Validation"
    },
    {
      "pattern": "(^|::)from_ec_(pem|der|components)\\b",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA",
        "key_bits": null,
        "function": "signature"
      },
      "note": "an EC key: ES256 (P-256) or ES384 (P-384) is chosen by the header or the Validation"
    },
    {
      "pattern": "(^|::)from_ed_(pem|der|components)\\b",
      "asset": {
        "family": "EdDSA",
        "algorithm": "Ed25519",
        "parameters": "Ed25519",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "(^|::)from_(base64_|urlsafe_base64_)?secret\\b|Header::default\\b|Validation::default\\b",
      "asset": {
        "family": "HMAC",
        "algorithm": "HMAC with SHA-256",
        "key_bits": null,
        "function": "other"
      },
      "note": "symmetric (HMAC): outside a public-key inventory; RustCrate constants cannot say `symmetric`, so the asset names HMAC. Header::default() and Validation::default() are HS256 (Algorithm's #[default])"
    }
  ]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "encode",
    "operation": "jwt-sign",
    "algorithm": [
      {
        "from": 0,
        "names": ALGORITHM
      },
      {
        "fromKey": true
      }
    ],
    "key": 2,
    "payload": 1,
    "note": "arg 0 is a &Header; its `alg` (Header::new(alg), or HS256 from Header::default()) decides. The key must match the family"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "decode",
    "operation": "jwt-verify",
    "algorithm": [
      {
        "from": 2,
        "names": ALGORITHM,
        "list": true
      },
      {
        "fromKey": true
      }
    ],
    "key": 1,
    "note": "arg 2 is a &Validation; its `algorithms` is the allow-list the header's alg must be in (decoding.rs:279-300)"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "Header::new",
    "operation": "other",
    "algorithm": [
      {
        "from": 0,
        "names": ALGORITHM
      }
    ],
    "note": "sets the alg that encode signs with"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "Validation::new",
    "operation": "other",
    "algorithm": [
      {
        "from": 0,
        "names": ALGORITHM
      }
    ],
    "note": "the allow-list decode accepts: [alg]"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "Validation::new_for_family",
    "operation": "other",
    "note": "every algorithm of an AlgorithmFamily (Hmac, Rsa, Ec, Ed)"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "crypto::sign",
    "operation": "sign",
    "algorithm": [
      {
        "from": 2,
        "names": ALGORITHM
      }
    ],
    "key": 1,
    "payload": 0
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "crypto::verify",
    "operation": "verify",
    "algorithm": [
      {
        "from": 3,
        "names": ALGORITHM
      }
    ],
    "key": 2
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "EncodingKey::from_rsa_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "note": "RS* or PS*: the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "EncodingKey::from_rsa_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "note": "RS* or PS*: the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "EncodingKey::from_ec_pem",
    "operation": "key-import",
    "note": "an EC key, ES256 (P-256) or ES384 (P-384): the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "EncodingKey::from_ec_der",
    "operation": "key-import",
    "note": "an EC key, ES256 (P-256) or ES384 (P-384): the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "EncodingKey::from_ed_pem",
    "operation": "key-import",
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
    "function": "signature",
    "protocol": "JWT",
    "api": "EncodingKey::from_ed_der",
    "operation": "key-import",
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
    "function": "other",
    "protocol": "JWT",
    "api": "EncodingKey::from_secret",
    "operation": "key-import",
    "scope": "symmetric",
    "note": "an HMAC secret (HS*); 12 rejects an empty secret"
  },
  {
    "function": "other",
    "protocol": "JWT",
    "api": "EncodingKey::from_base64_secret",
    "operation": "key-import",
    "scope": "symmetric",
    "note": "an HMAC secret (HS*); 12 rejects an empty secret"
  },
  {
    "function": "other",
    "protocol": "JWT",
    "api": "EncodingKey::from_urlsafe_base64_secret",
    "operation": "key-import",
    "scope": "symmetric",
    "note": "an HMAC secret (HS*); 12 rejects an empty secret"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_rsa_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "note": "RS* or PS*: the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_rsa_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "note": "RS* or PS*: the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_rsa_components",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "note": "RS* or PS*: the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_rsa_raw_components",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "note": "RS* or PS*: the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_ec_pem",
    "operation": "key-import",
    "note": "an EC key, ES256 (P-256) or ES384 (P-384): the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_ec_der",
    "operation": "key-import",
    "note": "an EC key, ES256 (P-256) or ES384 (P-384): the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_ec_components",
    "operation": "key-import",
    "note": "an EC key, ES256 (P-256) or ES384 (P-384): the header decides"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_ed_pem",
    "operation": "key-import",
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
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_ed_der",
    "operation": "key-import",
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
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_ed_components",
    "operation": "key-import",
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
    "function": "other",
    "protocol": "JWT",
    "api": "DecodingKey::from_secret",
    "operation": "key-import",
    "scope": "symmetric",
    "note": "an HMAC secret (HS*); 12 rejects an empty secret"
  },
  {
    "function": "other",
    "protocol": "JWT",
    "api": "DecodingKey::from_base64_secret",
    "operation": "key-import",
    "scope": "symmetric",
    "note": "an HMAC secret (HS*); 12 rejects an empty secret"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "DecodingKey::from_jwk",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "dangerous::insecure_decode",
    "operation": "other",
    "note": "DANGER: decodes with no signature and no claim validation (decoding.rs:304-320); added in 10.1.0"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "dangerous::insecure_decode_claims",
    "operation": "other",
    "note": "DANGER: no validation; added in 11.1.0"
  },
  {
    "function": "signature",
    "protocol": "JWT",
    "api": "decode_header",
    "operation": "other",
    "note": "reads the header only; verifies nothing"
  }
];

/** Calls that skip token verification. The switch grammar has no form for "the call itself is the unsafe choice": `arg: 0` with `unsafe: "absent"` is the closest form, and the notes say which calls are always unsafe. */
const SWITCHES: ConfigSwitch[] = [
  {
    "api": "dangerous::insecure_decode",
    "arg": 0,
    "concern": "jwt-verify",
    "unsafe": "absent",
    "note": "every call is unsafe: no signature or claim check (12.x, from 10.1.0)"
  },
  {
    "api": "dangerous::insecure_decode_claims",
    "arg": 0,
    "concern": "jwt-verify",
    "unsafe": "absent",
    "note": "every call is unsafe (12.x, from 11.1.0)"
  },
  {
    "api": "Validation().insecure_disable_signature_validation",
    "arg": 0,
    "concern": "jwt-verify",
    "unsafe": "absent",
    "note": "8.x to 10.x: every call turns signature checks off; removed in 11.0.0; taken from CHANGELOG.md, not verified against that version's source"
  },
  {
    "api": "dangerous_insecure_decode",
    "arg": 0,
    "concern": "jwt-verify",
    "unsafe": "absent",
    "note": "7.x: decodes with no signature check; removed in 8.0.0; taken from CHANGELOG.md, not verified against that version's source"
  },
  {
    "api": "dangerous_insecure_decode_with_validation",
    "arg": 0,
    "concern": "jwt-verify",
    "unsafe": "absent",
    "note": "7.x: no signature check; removed in 8.0.0; taken from CHANGELOG.md, not verified against that version's source"
  }
];

/**
 * jsonwebtoken (Rust crate): JWT encode and decode. The Algorithm in the Header or Validation decides; HS* are symmetric.
 *
 * ```ts
 * const crates = [...jsonwebtokenCrate().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function jsonwebtokenCrate() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: {name: "jsonwebtoken",ecosystem: "crates",modules: ["jsonwebtoken"],modeledFor: "12.x"}, rust: RUST, crypto: CRYPTO, switches: SWITCHES }],
  };
}

export default jsonwebtokenCrate;

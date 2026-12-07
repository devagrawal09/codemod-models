import type { AssetTable, ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** `Nid` curve constants (`nid.rs`) an `EcGroup` or `EcKey` is made from. */
const CURVES: AssetTable = {
  "X9_62_PRIME256V1": {
    "family": "EC",
    "algorithm": "EC P-256",
    "parameters": "P-256",
    "key_bits": 256
  },
  "SECP384R1": {
    "family": "EC",
    "algorithm": "EC P-384",
    "parameters": "P-384",
    "key_bits": 384
  },
  "SECP521R1": {
    "family": "EC",
    "algorithm": "EC P-521",
    "parameters": "P-521",
    "key_bits": 521
  },
  "SECP256K1": {
    "family": "EC",
    "algorithm": "EC secp256k1",
    "parameters": "secp256k1",
    "key_bits": 256
  },
  "SECP224R1": {
    "family": "EC",
    "algorithm": "EC P-224",
    "parameters": "P-224",
    "key_bits": 224
  },
  "X9_62_PRIME192V1": {
    "family": "EC",
    "algorithm": "EC P-192",
    "parameters": "P-192",
    "key_bits": 192
  }
};

/** `KeyType` constants (`pkey.rs`) for `PKey::private_key_from_seed` and friends. */
const KEY_TYPES: AssetTable = {
  "ML_DSA_44": {
    "family": "ML-DSA",
    "algorithm": "ML-DSA-44",
    "parameters": "ML-DSA-44",
    "key_bits": null,
    "function": "signature"
  },
  "ML_DSA_65": {
    "family": "ML-DSA",
    "algorithm": "ML-DSA-65",
    "parameters": "ML-DSA-65",
    "key_bits": null,
    "function": "signature"
  },
  "ML_DSA_87": {
    "family": "ML-DSA",
    "algorithm": "ML-DSA-87",
    "parameters": "ML-DSA-87",
    "key_bits": null,
    "function": "signature"
  },
  "ML_KEM_512": {
    "family": "ML-KEM",
    "algorithm": "ML-KEM-512",
    "parameters": "ML-KEM-512",
    "key_bits": null,
    "function": "key_exchange"
  },
  "ML_KEM_768": {
    "family": "ML-KEM",
    "algorithm": "ML-KEM-768",
    "parameters": "ML-KEM-768",
    "key_bits": null,
    "function": "key_exchange"
  },
  "ML_KEM_1024": {
    "family": "ML-KEM",
    "algorithm": "ML-KEM-1024",
    "parameters": "ML-KEM-1024",
    "key_bits": null,
    "function": "key_exchange"
  },
  "ED25519": {
    "family": "EdDSA",
    "algorithm": "Ed25519",
    "parameters": "Ed25519",
    "key_bits": 256,
    "function": "signature"
  },
  "ED448": {
    "family": "EdDSA",
    "algorithm": "Ed448",
    "parameters": "Ed448",
    "key_bits": 448,
    "function": "signature"
  },
  "X25519": {
    "family": "X25519",
    "algorithm": "X25519",
    "parameters": "X25519",
    "key_bits": 256,
    "function": "key_exchange"
  },
  "X448": {
    "family": "X448",
    "algorithm": "X448",
    "parameters": "X448",
    "key_bits": 448,
    "function": "key_exchange"
  },
  "RSA": {
    "family": "RSA",
    "algorithm": "RSA",
    "key_bits": null
  },
  "RSA_PSS": {
    "family": "RSA",
    "algorithm": "RSA-PSS",
    "key_bits": null,
    "function": "signature"
  },
  "DSA": {
    "family": "DSA",
    "algorithm": "DSA",
    "key_bits": null,
    "function": "signature"
  },
  "DH": {
    "family": "DH",
    "algorithm": "DH",
    "key_bits": null,
    "function": "key_exchange"
  },
  "EC": {
    "family": "EC",
    "algorithm": "EC",
    "key_bits": null
  }
};

/** OpenSSL group names a `set_groups_list` string may hold (colon-separated). */
const TLS_GROUPS: AssetTable = {
  "X25519MLKEM768": {
    "family": "ML-KEM",
    "algorithm": "X25519MLKEM768",
    "parameters": "X25519+ML-KEM-768",
    "key_bits": null,
    "function": "key_exchange"
  },
  "SecP256r1MLKEM768": {
    "family": "ML-KEM",
    "algorithm": "SecP256r1MLKEM768",
    "parameters": "P-256+ML-KEM-768",
    "key_bits": null,
    "function": "key_exchange"
  },
  "SecP384r1MLKEM1024": {
    "family": "ML-KEM",
    "algorithm": "SecP384r1MLKEM1024",
    "parameters": "P-384+ML-KEM-1024",
    "key_bits": null,
    "function": "key_exchange"
  },
  "MLKEM512": {
    "family": "ML-KEM",
    "algorithm": "ML-KEM-512",
    "parameters": "ML-KEM-512",
    "key_bits": null,
    "function": "key_exchange"
  },
  "MLKEM768": {
    "family": "ML-KEM",
    "algorithm": "ML-KEM-768",
    "parameters": "ML-KEM-768",
    "key_bits": null,
    "function": "key_exchange"
  },
  "MLKEM1024": {
    "family": "ML-KEM",
    "algorithm": "ML-KEM-1024",
    "parameters": "ML-KEM-1024",
    "key_bits": null,
    "function": "key_exchange"
  },
  "X25519": {
    "family": "X25519",
    "algorithm": "X25519",
    "parameters": "X25519",
    "key_bits": 256,
    "function": "key_exchange"
  },
  "X448": {
    "family": "X448",
    "algorithm": "X448",
    "parameters": "X448",
    "key_bits": 448,
    "function": "key_exchange"
  },
  "P-256": {
    "family": "ECDH",
    "algorithm": "ECDH P-256",
    "parameters": "P-256",
    "key_bits": 256,
    "function": "key_exchange"
  },
  "prime256v1": {
    "family": "ECDH",
    "algorithm": "ECDH P-256",
    "parameters": "P-256",
    "key_bits": 256,
    "function": "key_exchange"
  },
  "P-384": {
    "family": "ECDH",
    "algorithm": "ECDH P-384",
    "parameters": "P-384",
    "key_bits": 384,
    "function": "key_exchange"
  },
  "secp384r1": {
    "family": "ECDH",
    "algorithm": "ECDH P-384",
    "parameters": "P-384",
    "key_bits": 384,
    "function": "key_exchange"
  },
  "P-521": {
    "family": "ECDH",
    "algorithm": "ECDH P-521",
    "parameters": "P-521",
    "key_bits": 521,
    "function": "key_exchange"
  },
  "secp521r1": {
    "family": "ECDH",
    "algorithm": "ECDH P-521",
    "parameters": "P-521",
    "key_bits": 521,
    "function": "key_exchange"
  },
  "ffdhe2048": {
    "family": "DH",
    "algorithm": "FFDHE2048",
    "parameters": "ffdhe2048",
    "key_bits": 2048,
    "function": "key_exchange"
  },
  "ffdhe3072": {
    "family": "DH",
    "algorithm": "FFDHE3072",
    "parameters": "ffdhe3072",
    "key_bits": 3072,
    "function": "key_exchange"
  },
  "ffdhe4096": {
    "family": "DH",
    "algorithm": "FFDHE4096",
    "parameters": "ffdhe4096",
    "key_bits": 4096,
    "function": "key_exchange"
  }
};

/** The crate's crypto facts for the Rust pass: the call that makes a key names its algorithm (`Rsa::generate(bits)`, a `Nid` curve, `PKey::generate_ed25519`, a `KeyType`); `sign`, `derive`, `encrypt` and `x509` take it from the key. Symmetric, hash and utility modules are not public-key APIs. */
const RUST: RustCrate = {
  "crate": "openssl",
  "kind": "multi",
  "note": "openssl: the key decides sign, verify, derive and encrypt (PKey, Rsa, EcKey); the algorithm is named where the key is made, and TLS negotiates",
  "notPublicKey": "(^|::)(aes|symm|cipher|cipher_ctx|hash|sha|md|md_ctx|memcmp|rand|base64|kdf|pkcs5|envelope|error|bn|asn1|nid|string|stack|version|conf|lib_ctx|provider|fips|ex_data|srtp|init|BigNum|MessageDigest|SslMethod)(::|$)",
  "constants": [
    {
      "pattern": "KeyType::ML_DSA_44\\b",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-44",
        "parameters": "ML-DSA-44",
        "key_bits": null,
        "function": "signature"
      },
      "note": "OpenSSL 3.5 or newer at run time (ossl350)"
    },
    {
      "pattern": "KeyType::ML_DSA_65\\b",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-65",
        "parameters": "ML-DSA-65",
        "key_bits": null,
        "function": "signature"
      },
      "note": "OpenSSL 3.5 or newer at run time (ossl350)"
    },
    {
      "pattern": "KeyType::ML_DSA_87\\b",
      "asset": {
        "family": "ML-DSA",
        "algorithm": "ML-DSA-87",
        "parameters": "ML-DSA-87",
        "key_bits": null,
        "function": "signature"
      },
      "note": "OpenSSL 3.5 or newer at run time (ossl350)"
    },
    {
      "pattern": "KeyType::ML_KEM_512\\b",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-512",
        "parameters": "ML-KEM-512",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "OpenSSL 3.5 or newer at run time (ossl350)"
    },
    {
      "pattern": "KeyType::ML_KEM_768\\b",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-768",
        "parameters": "ML-KEM-768",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "OpenSSL 3.5 or newer at run time (ossl350)"
    },
    {
      "pattern": "KeyType::ML_KEM_1024\\b",
      "asset": {
        "family": "ML-KEM",
        "algorithm": "ML-KEM-1024",
        "parameters": "ML-KEM-1024",
        "key_bits": null,
        "function": "key_exchange"
      },
      "note": "OpenSSL 3.5 or newer at run time (ossl350)"
    },
    {
      "pattern": "generate_ed25519|(Id|KeyType)::ED25519\\b",
      "asset": {
        "family": "EdDSA",
        "algorithm": "Ed25519",
        "parameters": "Ed25519",
        "key_bits": 256,
        "function": "signature"
      }
    },
    {
      "pattern": "generate_ed448|(Id|KeyType)::ED448\\b",
      "asset": {
        "family": "EdDSA",
        "algorithm": "Ed448",
        "parameters": "Ed448",
        "key_bits": 448,
        "function": "signature"
      }
    },
    {
      "pattern": "generate_x25519|(Id|KeyType)::X25519\\b",
      "asset": {
        "family": "X25519",
        "algorithm": "X25519",
        "parameters": "X25519",
        "key_bits": 256,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "generate_x448|(Id|KeyType)::X448\\b",
      "asset": {
        "family": "X448",
        "algorithm": "X448",
        "parameters": "X448",
        "key_bits": 448,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "Nid::X9_62_PRIME256V1\\b",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-256",
        "parameters": "P-256",
        "key_bits": 256
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "Nid::SECP384R1\\b",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-384",
        "parameters": "P-384",
        "key_bits": 384
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "Nid::SECP521R1\\b",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-521",
        "parameters": "P-521",
        "key_bits": 521
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "Nid::SECP256K1\\b",
      "asset": {
        "family": "EC",
        "algorithm": "EC secp256k1",
        "parameters": "secp256k1",
        "key_bits": 256
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "Nid::SECP224R1\\b",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-224",
        "parameters": "P-224",
        "key_bits": 224
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "Nid::X9_62_PRIME192V1\\b",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-192",
        "parameters": "P-192",
        "key_bits": 192
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "ec_gen\\(\\s*\"(P-256|prime256v1|secp256r1)\"",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-256",
        "parameters": "P-256",
        "key_bits": 256
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "ec_gen\\(\\s*\"(P-384|secp384r1)\"",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-384",
        "parameters": "P-384",
        "key_bits": 384
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "ec_gen\\(\\s*\"(P-521|secp521r1)\"",
      "asset": {
        "family": "EC",
        "algorithm": "EC P-521",
        "parameters": "P-521",
        "key_bits": 521
      },
      "note": "an EC key: ECDSA or ECDH is decided by its use"
    },
    {
      "pattern": "Rsa::generate(_with_e)?\\(\\s*1024\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA",
        "key_bits": 1024
      }
    },
    {
      "pattern": "Rsa::generate(_with_e)?\\(\\s*2048\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA",
        "key_bits": 2048
      }
    },
    {
      "pattern": "Rsa::generate(_with_e)?\\(\\s*3072\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA",
        "key_bits": 3072
      }
    },
    {
      "pattern": "Rsa::generate(_with_e)?\\(\\s*4096\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA",
        "key_bits": 4096
      }
    },
    {
      "pattern": "(^|::)Rsa::|from_rsa\\b|(Id|KeyType)::RSA(_PSS)?\\b",
      "asset": {
        "family": "RSA",
        "algorithm": "RSA",
        "key_bits": null
      },
      "note": "RSA: the modulus is the key's (Rsa::generate(bits) names it)"
    },
    {
      "pattern": "Dsa::generate(_params)?\\(\\s*1024\\b",
      "asset": {
        "family": "DSA",
        "algorithm": "DSA",
        "key_bits": 1024,
        "function": "signature"
      }
    },
    {
      "pattern": "Dsa::generate(_params)?\\(\\s*2048\\b",
      "asset": {
        "family": "DSA",
        "algorithm": "DSA",
        "key_bits": 2048,
        "function": "signature"
      }
    },
    {
      "pattern": "Dsa::generate(_params)?\\(\\s*3072\\b",
      "asset": {
        "family": "DSA",
        "algorithm": "DSA",
        "key_bits": 3072,
        "function": "signature"
      }
    },
    {
      "pattern": "(^|::)Dsa::|from_dsa\\b",
      "asset": {
        "family": "DSA",
        "algorithm": "DSA",
        "key_bits": null,
        "function": "signature"
      }
    },
    {
      "pattern": "Dh::get_1024_160\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "parameters": "RFC 5114 1024-bit MODP, 160-bit subgroup",
        "key_bits": 1024,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "Dh::get_2048_(224|256)\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "parameters": "RFC 5114 2048-bit MODP",
        "key_bits": 2048,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "Dh::generate_params\\(\\s*1024\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "key_bits": 1024,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "Dh::generate_params\\(\\s*2048\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "key_bits": 2048,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "Dh::generate_params\\(\\s*3072\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "key_bits": 3072,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "Dh::generate_params\\(\\s*4096\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "key_bits": 4096,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "(^|::)Dh::|from_dhx?\\b",
      "asset": {
        "family": "DH",
        "algorithm": "DH",
        "key_bits": null,
        "function": "key_exchange"
      }
    },
    {
      "pattern": "(^|::)EcdsaSig::",
      "asset": {
        "family": "ECDSA",
        "algorithm": "ECDSA",
        "key_bits": null,
        "function": "signature"
      },
      "note": "the EcKey's curve decides"
    }
  ],
  "tlsMethods": [
    "set_verify",
    "set_verify_callback",
    "set_min_proto_version",
    "set_max_proto_version",
    "set_cipher_list",
    "set_ciphersuites",
    "set_groups_list",
    "set_sigalgs_list",
    "set_verify_hostname",
    "verify_hostname",
    "set_ca_file",
    "set_default_verify_paths"
  ],
  "returns": {
    "ssl::SslContext::builder": { "type": "ssl::SslContextBuilder", "fallible": true },
    "ssl::SslContextBuilder::new": { "type": "ssl::SslContextBuilder", "fallible": true },
    "ssl::SslConnector::builder": { "type": "ssl::SslConnectorBuilder", "fallible": true },
    "ssl::SslConnectorBuilder::build": { "type": "ssl::SslConnector" },
    "ssl::SslConnector::configure": { "type": "ssl::ConnectConfiguration", "fallible": true },
    "ssl::SslAcceptor::mozilla_intermediate": { "type": "ssl::SslAcceptorBuilder", "fallible": true },
    "ssl::SslAcceptor::mozilla_intermediate_v5": { "type": "ssl::SslAcceptorBuilder", "fallible": true },
    "ssl::SslAcceptor::mozilla_modern": { "type": "ssl::SslAcceptorBuilder", "fallible": true },
    "ssl::SslAcceptor::mozilla_modern_v5": { "type": "ssl::SslAcceptorBuilder", "fallible": true },
    "ssl::SslAcceptorBuilder::build": { "type": "ssl::SslAcceptor" },
    "ssl::SslContextBuilder::build": { "type": "ssl::SslContext" }
  }
};

/** The crate's calls, by Rust path (`module::Type::fn`, `module::Type().method`). Documentation of the API; the Rust pass reads `rust`, not this list. `fromKey` means the key passed decides. */
const CRYPTO: CryptoOp[] = [
  {
    "api": "rsa::Rsa::generate",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "keySize": 0
  },
  {
    "api": "rsa::Rsa::generate_with_e",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "keySize": 0
  },
  {
    "api": "rsa::Rsa::private_key_from_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa::private_key_from_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa::public_key_from_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa::public_key_from_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa::public_key_from_pem_pkcs1",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa::public_key_from_der_pkcs1",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa::private_key_from_pem_passphrase",
    "operation": "key-import",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null
        }
      }
    ],
    "note": "RSA; the modulus is the key's"
  },
  {
    "api": "rsa::Rsa().public_encrypt",
    "operation": "encrypt",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "public_key_encryption"
        }
      }
    ],
    "function": "public_key_encryption",
    "note": "the Padding argument (PKCS1, PKCS1_OAEP) picks the scheme"
  },
  {
    "api": "rsa::Rsa().private_decrypt",
    "operation": "decrypt",
    "algorithm": [
      {
        "fixed": {
          "family": "RSA",
          "algorithm": "RSA",
          "key_bits": null,
          "function": "public_key_encryption"
        }
      }
    ],
    "function": "public_key_encryption"
  },
  {
    "api": "rsa::Rsa().private_encrypt",
    "operation": "sign",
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
    "function": "signature",
    "note": "raw RSA private-key operation"
  },
  {
    "api": "rsa::Rsa().public_decrypt",
    "operation": "verify",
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
    "function": "signature",
    "note": "raw RSA public-key operation"
  },
  {
    "api": "ec::EcGroup::from_curve_name",
    "operation": "other",
    "algorithm": [
      {
        "from": 0,
        "names": CURVES
      }
    ],
    "curve": 0
  },
  {
    "api": "ec::EcKey::from_curve_name",
    "operation": "other",
    "algorithm": [
      {
        "from": 0,
        "names": CURVES
      }
    ],
    "curve": 0
  },
  {
    "api": "ec::EcKey::generate",
    "operation": "keygen",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the EcGroup passed decides the curve"
  },
  {
    "api": "ec::EcKey::private_key_from_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "ec::EcKey::public_key_from_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "ec::EcKey::private_key_from_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "ec::EcKey::public_key_from_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0
  },
  {
    "api": "ecdsa::EcdsaSig::sign",
    "operation": "sign",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 1,
    "function": "signature",
    "payload": 0,
    "note": "ECDSA on the EcKey's curve"
  },
  {
    "api": "ecdsa::EcdsaSig().verify",
    "operation": "verify",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 1,
    "function": "signature",
    "payload": 0,
    "note": "ECDSA on the EcKey's curve"
  },
  {
    "api": "dsa::Dsa::generate",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "DSA",
          "algorithm": "DSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "keySize": 0
  },
  {
    "api": "dsa::Dsa::generate_params",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "DSA",
          "algorithm": "DSA",
          "key_bits": null,
          "function": "signature"
        }
      }
    ],
    "keySize": 0
  },
  {
    "api": "dh::Dh::generate_params",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "DH",
          "algorithm": "DH",
          "key_bits": null,
          "function": "key_exchange"
        }
      }
    ],
    "keySize": 0
  },
  {
    "api": "dh::Dh::get_1024_160",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "DH",
          "algorithm": "DH",
          "parameters": "RFC 5114 1024-bit MODP, 160-bit subgroup",
          "key_bits": 1024,
          "function": "key_exchange"
        }
      }
    ]
  },
  {
    "api": "dh::Dh::get_2048_224",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "DH",
          "algorithm": "DH",
          "parameters": "RFC 5114 2048-bit MODP",
          "key_bits": 2048,
          "function": "key_exchange"
        }
      }
    ]
  },
  {
    "api": "dh::Dh::get_2048_256",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "DH",
          "algorithm": "DH",
          "parameters": "RFC 5114 2048-bit MODP",
          "key_bits": 2048,
          "function": "key_exchange"
        }
      }
    ]
  },
  {
    "api": "dh::Dh().compute_key",
    "operation": "key-agreement",
    "algorithm": [
      {
        "fixed": {
          "family": "DH",
          "algorithm": "DH",
          "key_bits": null,
          "function": "key_exchange"
        }
      }
    ],
    "function": "key_exchange"
  },
  {
    "api": "pkey::PKey::generate_ed25519",
    "operation": "keygen",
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
    "api": "pkey::PKey::generate_ed448",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "EdDSA",
          "algorithm": "Ed448",
          "parameters": "Ed448",
          "key_bits": 448,
          "function": "signature"
        }
      }
    ]
  },
  {
    "api": "pkey::PKey::generate_x25519",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "X25519",
          "algorithm": "X25519",
          "parameters": "X25519",
          "key_bits": 256,
          "function": "key_exchange"
        }
      }
    ]
  },
  {
    "api": "pkey::PKey::generate_x448",
    "operation": "keygen",
    "algorithm": [
      {
        "fixed": {
          "family": "X448",
          "algorithm": "X448",
          "parameters": "X448",
          "key_bits": 448,
          "function": "key_exchange"
        }
      }
    ]
  },
  {
    "api": "pkey::PKey::ec_gen",
    "operation": "keygen",
    "algorithm": [
      {
        "from": 0,
        "names": "curve"
      }
    ],
    "curve": 0,
    "note": "a curve name string (\"P-256\", \"prime256v1\")"
  },
  {
    "api": "pkey::PKey::private_key_from_seed",
    "operation": "keygen",
    "algorithm": [
      {
        "from": 1,
        "names": KEY_TYPES
      }
    ],
    "note": "ML-DSA / ML-KEM from a seed (OpenSSL 3.5, ossl350)"
  },
  {
    "api": "pkey::PKey::private_key_from_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::private_key_from_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::private_key_from_pkcs8",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::private_key_from_pem_passphrase",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::private_key_from_pkcs8_passphrase",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::public_key_from_pem",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::public_key_from_der",
    "operation": "key-import",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the encoded key carries its algorithm"
  },
  {
    "api": "pkey::PKey::private_key_from_raw_bytes",
    "operation": "key-import",
    "algorithm": [
      {
        "from": 1,
        "names": KEY_TYPES
      }
    ],
    "note": "arg 1 is an Id (ED25519, X25519, ...)"
  },
  {
    "api": "pkey::PKey::public_key_from_raw_bytes",
    "operation": "key-import",
    "algorithm": [
      {
        "from": 1,
        "names": KEY_TYPES
      }
    ],
    "note": "arg 1 is an Id"
  },
  {
    "api": "sign::Signer::new",
    "operation": "sign",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 1,
    "function": "signature",
    "note": "arg 0 is the digest; the key's type is the signature algorithm"
  },
  {
    "api": "sign::Signer::new_without_digest",
    "operation": "sign",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "signature",
    "note": "Ed25519 / Ed448 / ML-DSA keys"
  },
  {
    "api": "sign::Signer().sign_oneshot_to_vec",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromMaker": true
      }
    ],
    "payload": 0
  },
  {
    "api": "sign::Signer().sign_to_vec",
    "operation": "sign",
    "function": "signature",
    "algorithm": [
      {
        "fromMaker": true
      }
    ]
  },
  {
    "api": "sign::Verifier::new",
    "operation": "verify",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 1,
    "function": "signature",
    "note": "the key's type is the signature algorithm"
  },
  {
    "api": "sign::Verifier::new_without_digest",
    "operation": "verify",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "signature"
  },
  {
    "api": "sign::Verifier().verify",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fromMaker": true
      }
    ]
  },
  {
    "api": "sign::Verifier().verify_oneshot",
    "operation": "verify",
    "function": "signature",
    "algorithm": [
      {
        "fromMaker": true
      }
    ],
    "payload": 1
  },
  {
    "api": "derive::Deriver::new",
    "operation": "key-agreement",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "key_exchange",
    "note": "ECDH, X25519, X448 or DH from the key"
  },
  {
    "api": "derive::Deriver().derive_to_vec",
    "operation": "key-agreement",
    "function": "key_exchange",
    "algorithm": [
      {
        "fromMaker": true
      }
    ]
  },
  {
    "api": "encrypt::Encrypter::new",
    "operation": "encrypt",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "public_key_encryption",
    "note": "RSA from the key; set_rsa_padding picks PKCS1 or OAEP"
  },
  {
    "api": "encrypt::Decrypter::new",
    "operation": "decrypt",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "public_key_encryption"
  },
  {
    "api": "x509::X509::from_pem",
    "operation": "cert-parse",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the certificate carries its key and signature algorithms"
  },
  {
    "api": "x509::X509::from_der",
    "operation": "cert-parse",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the certificate carries its key and signature algorithms"
  },
  {
    "api": "x509::X509::stack_from_pem",
    "operation": "cert-parse",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "note": "the certificate carries its key and signature algorithms"
  },
  {
    "api": "x509::X509Builder().sign",
    "operation": "sign",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "signature",
    "note": "arg 1 is the digest; the key signs the certificate"
  },
  {
    "api": "x509::X509().verify",
    "operation": "cert-verify",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "signature",
    "note": "checks the certificate's signature with the given key only (no chain)"
  },
  {
    "api": "x509::X509ReqBuilder().sign",
    "operation": "sign",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "signature"
  },
  {
    "api": "x509::X509Req().verify",
    "operation": "cert-verify",
    "algorithm": [
      {
        "fromKey": true
      }
    ],
    "key": 0,
    "function": "signature"
  },
  {
    "api": "ssl::SslConnector::builder",
    "operation": "tls-config",
    "function": "key_exchange",
    "protocol": "TLS",
    "note": "negotiated with the peer; OpenSSL's defaults apply unless the builder sets lists"
  },
  {
    "api": "ssl::SslAcceptor::mozilla_intermediate_v5",
    "operation": "tls-config",
    "function": "key_exchange",
    "protocol": "TLS"
  },
  {
    "api": "ssl::SslAcceptor::mozilla_modern_v5",
    "operation": "tls-config",
    "function": "key_exchange",
    "protocol": "TLS"
  },
  {
    "api": "ssl::SslContext::builder",
    "operation": "tls-config",
    "function": "key_exchange",
    "protocol": "TLS"
  },
  {
    "api": "ssl::SslContextBuilder().set_groups_list",
    "operation": "tls-config",
    "function": "key_exchange",
    "protocol": "TLS",
    "algorithm": [
      {
        "from": 0,
        "names": TLS_GROUPS,
        "list": true
      }
    ],
    "note": "one colon-separated string (\"X25519MLKEM768:X25519\"); the table names its entries"
  },
  {
    "api": "ssl::SslContextBuilder().set_cert_store",
    "operation": "tls-config",
    "function": "other",
    "protocol": "TLS",
    "note": "Installs the trust store used for peer certificate verification; does not verify a certificate or select an algorithm at this call."
  },
  {
    "api": "ssl::SslContextBuilder().set_cipher_list",
    "operation": "tls-config",
    "function": "key_exchange",
    "protocol": "TLS",
    "note": "TLS 1.2 cipher string (ECDHE-RSA-..., the key exchange and authentication are part of each name)"
  },
  {
    "api": "ssl::SslContextBuilder().set_sigalgs_list",
    "operation": "tls-config",
    "function": "signature",
    "protocol": "TLS",
    "note": "signature algorithm string (\"ECDSA+SHA256:RSA-PSS+SHA256\")"
  },
  {
    "api": "ssl::SslContextBuilder().set_ciphersuites",
    "operation": "tls-config",
    "scope": "symmetric",
    "protocol": "TLS",
    "note": "TLS 1.3 suites name only the AEAD and hash"
  },
  {
    "api": "symm::encrypt",
    "operation": "encrypt",
    "scope": "symmetric",
    "note": "symm, aes, cipher, cipher_ctx, envelope and pkcs5 are symmetric: not enumerated"
  },
  {
    "api": "hash::hash",
    "operation": "other",
    "scope": "symmetric",
    "note": "hash, sha, md, md_ctx, kdf and memcmp are hashes and KDFs: not enumerated"
  }
];

// The connector and acceptor builders expose the context methods via DerefMut.
for (const op of CRYPTO.filter(({ api }) => api.startsWith("ssl::SslContextBuilder()."))) {
  for (const builder of ["SslConnectorBuilder", "SslAcceptorBuilder"]) {
    CRYPTO.push({ ...op, api: op.api.replace("SslContextBuilder", builder) });
  }
}

/** TLS settings that weaken verification or the protocol version. `SslConnectorBuilder` and `SslAcceptorBuilder` deref to `SslContextBuilder`. */
const SWITCHES: ConfigSwitch[] = [
  {
    "api": "ssl::SslContextBuilder().set_verify",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::SslContextBuilder().set_verify_callback",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::SslConnectorBuilder().set_verify",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::SslConnectorBuilder().set_verify_callback",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::SslAcceptorBuilder().set_verify",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::SslAcceptorBuilder().set_verify_callback",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::Ssl().set_verify",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::Ssl().set_verify_callback",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      "SslVerifyMode::NONE"
    ],
    "note": "SSL_VERIFY_NONE: the peer's certificate is not checked (ssl/mod.rs:409)"
  },
  {
    "api": "ssl::ConnectConfiguration().verify_hostname",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      false
    ],
    "note": "the certificate is not matched to the host name (connector.rs:158)"
  },
  {
    "api": "ssl::ConnectConfiguration().set_verify_hostname",
    "arg": 0,
    "concern": "tls-verify",
    "unsafe": [
      false
    ]
  },
  {
    "api": "ssl::SslContextBuilder().set_min_proto_version",
    "arg": 0,
    "concern": "tls-version",
    "unsafe": [
      "None",
      "Some(SslVersion::SSL3)",
      "Some(SslVersion::TLS1)",
      "Some(SslVersion::TLS1_1)"
    ],
    "note": "None enables every version OpenSSL supports (ssl/mod.rs:1229-1233)"
  },
  {
    "api": "ssl::SslConnectorBuilder().set_min_proto_version",
    "arg": 0,
    "concern": "tls-version",
    "unsafe": [
      "None",
      "Some(SslVersion::SSL3)",
      "Some(SslVersion::TLS1)",
      "Some(SslVersion::TLS1_1)"
    ],
    "note": "None enables every version OpenSSL supports (ssl/mod.rs:1229-1233)"
  },
  {
    "api": "ssl::SslAcceptorBuilder().set_min_proto_version",
    "arg": 0,
    "concern": "tls-version",
    "unsafe": [
      "None",
      "Some(SslVersion::SSL3)",
      "Some(SslVersion::TLS1)",
      "Some(SslVersion::TLS1_1)"
    ],
    "note": "None enables every version OpenSSL supports (ssl/mod.rs:1229-1233)"
  },
  {
    "api": "ssl::Ssl().set_min_proto_version",
    "arg": 0,
    "concern": "tls-version",
    "unsafe": [
      "None",
      "Some(SslVersion::SSL3)",
      "Some(SslVersion::TLS1)",
      "Some(SslVersion::TLS1_1)"
    ],
    "note": "None enables every version OpenSSL supports (ssl/mod.rs:1229-1233)"
  }
];

/**
 * openssl: public-key parts of the OpenSSL bindings (rsa, ec, dsa, dh, pkey, sign, derive, encrypt, x509, ssl). The key decides sign, verify, derive and encrypt; the call that makes a key names it.
 *
 * ```ts
 * const crates = [...openssl().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function openssl() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: {name: "openssl",ecosystem: "crates",modules: ["openssl"],modeledFor: "0.10.x"}, rust: RUST, crypto: CRYPTO, switches: SWITCHES }],
  };
}

export default openssl;

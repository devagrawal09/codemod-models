import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "aws-sdk",
    ecosystem: "npm",
    modules: [
      "aws-sdk"
    ],
    modeledFor: "2.x"
  },
  types: {
    "KMS()": [
      "KMS"
    ]
  },
  crypto: [
    {
      api: "KMS().sign",
      operation: "sign",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "SigningAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().verify",
      operation: "verify",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "SigningAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().encrypt",
      operation: "encrypt",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncryptionAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().decrypt",
      operation: "decrypt",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncryptionAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().reEncrypt",
      operation: "encrypt",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "DestinationEncryptionAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().createKey",
      operation: "keygen",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeySpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        },
        {
          from: {
            arg: 0,
            option: "CustomerMasterKeySpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().generateDataKeyPair",
      operation: "keygen",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeyPairSpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().generateDataKeyPairWithoutPlaintext",
      operation: "keygen",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeyPairSpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().deriveSharedSecret",
      operation: "key-agreement",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeyAgreementAlgorithm"
          },
          names: {
            ECDH: {
              family: "ECDH",
              algorithm: "ECDH",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().getParametersForImport",
      operation: "key-import",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "WrappingAlgorithm"
          },
          names: {
            RSAES_PKCS1_V1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA_AES_KEY_WRAP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1 and AES key wrap",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA_AES_KEY_WRAP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256 and AES key wrap",
              key_bits: null,
              function: "public_key_encryption"
            },
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            }
          }
        },
        {
          from: {
            arg: 0,
            option: "WrappingKeySpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    }
  ],
  inert: [
    "*",
    "*.*",
    "*.*.*",
    "*.*.*.*",
    "*.*.*.*.*"
  ]
};

const KMS_CLIENT: LibrarySecurity = {
  library: {
    name: "aws-sdk",
    ecosystem: "npm",
    modules: [
      "aws-sdk/clients/kms"
    ],
    modeledFor: "2.x"
  },
  crypto: [
    {
      api: "default().sign",
      operation: "sign",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "SigningAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().verify",
      operation: "verify",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "SigningAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().encrypt",
      operation: "encrypt",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncryptionAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().decrypt",
      operation: "decrypt",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncryptionAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().reEncrypt",
      operation: "encrypt",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "DestinationEncryptionAlgorithm"
          },
          names: {
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSASSA_PSS_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PSS_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RSASSA_PKCS1_V1_5_SHA_512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_256: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-256",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_384: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-384",
              key_bits: null,
              function: "signature"
            },
            ECDSA_SHA_512: {
              family: "ECDSA",
              algorithm: "ECDSA with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ED25519_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ED25519_PH_SHA_512: {
              family: "EdDSA",
              algorithm: "Ed25519ph (pre-hashed, SHA-512)",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
            },
            ML_DSA_SHAKE_256: {
              family: "ML-DSA",
              algorithm: "ML-DSA",
              key_bits: null,
              function: "signature"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            },
            SM2DSA: {
              family: "SM2",
              algorithm: "SM2 signature",
              key_bits: 256,
              function: "signature"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().createKey",
      operation: "keygen",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeySpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        },
        {
          from: {
            arg: 0,
            option: "CustomerMasterKeySpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().generateDataKeyPair",
      operation: "keygen",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeyPairSpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().generateDataKeyPairWithoutPlaintext",
      operation: "keygen",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeyPairSpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().deriveSharedSecret",
      operation: "key-agreement",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "KeyAgreementAlgorithm"
          },
          names: {
            ECDH: {
              family: "ECDH",
              algorithm: "ECDH",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().getParametersForImport",
      operation: "key-import",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "WrappingAlgorithm"
          },
          names: {
            RSAES_PKCS1_V1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSAES_OAEP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA_AES_KEY_WRAP_SHA_1: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-1 and AES key wrap",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA_AES_KEY_WRAP_SHA_256: {
              family: "RSA",
              algorithm: "RSAES-OAEP with SHA-256 and AES key wrap",
              key_bits: null,
              function: "public_key_encryption"
            },
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            }
          }
        },
        {
          from: {
            arg: 0,
            option: "WrappingKeySpec"
          },
          names: {
            RSA_2048: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 2048,
              function: "other"
            },
            RSA_3072: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 3072,
              function: "other"
            },
            RSA_4096: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: 4096,
              function: "other"
            },
            ECC_NIST_P256: {
              family: "ECDSA",
              algorithm: "EC key pair P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_P384: {
              family: "ECDSA",
              algorithm: "EC key pair P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            ECC_NIST_P521: {
              family: "ECDSA",
              algorithm: "EC key pair P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            ECC_SECG_P256K1: {
              family: "ECDSA",
              algorithm: "EC key pair secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            ECC_NIST_EDWARDS25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "other"
            },
            SM2: {
              family: "SM2",
              algorithm: "SM2 key pair",
              key_bits: 256,
              function: "other"
            },
            SYMMETRIC_DEFAULT: "symmetric",
            HMAC_224: "symmetric",
            HMAC_256: "symmetric",
            HMAC_384: "symmetric",
            HMAC_512: "symmetric",
            ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            ML_KEM_512: {
              family: "ML-KEM",
              algorithm: "ML-KEM-512",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_768: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            ML_KEM_1024: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    }
  ],
  inert: [
    "default",
    "default().*"
  ]
};

/**
 * aws-sdk (v2). `new AWS.KMS().sign(params)` (or the client of `aws-sdk/clients/kms`) asks KMS to use a key it holds.
 * The code names the algorithm in `SigningAlgorithm`, `EncryptionAlgorithm`, `KeySpec` or `KeyAgreementAlgorithm`.
 * The rest of the SDK is not modeled.
 */
export function awsSdk() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY, KMS_CLIENT],
  };
}

export default awsSdk;
export * from "./inventory.ts";

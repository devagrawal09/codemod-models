import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@aws-sdk/client-kms",
    ecosystem: "npm",
    modules: [
      "@aws-sdk/client-kms"
    ],
    modeledFor: "3.x"
  },
  types: {
    "KMS()": [
      "KMS"
    ],
    "KMSClient()": [
      "KMSClient"
    ]
  },
  crypto: [
    {
      api: "SignCommand",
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
      api: "VerifyCommand",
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
      api: "EncryptCommand",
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
      api: "DecryptCommand",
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
      api: "ReEncryptCommand",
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
      api: "CreateKeyCommand",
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
      api: "GenerateDataKeyPairCommand",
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
      api: "GenerateDataKeyPairWithoutPlaintextCommand",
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
      api: "DeriveSharedSecretCommand",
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
      api: "GetParametersForImportCommand",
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
    },
    {
      api: "EncapsulateCommand",
      operation: "kem",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncapsulationAlgorithm"
          },
          names: {
            ML_KEM: {
              family: "ML-KEM",
              algorithm: "ML-KEM",
              key_bits: null,
              function: "key_exchange"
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
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "DecapsulateCommand",
      operation: "kem",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncapsulationAlgorithm"
          },
          names: {
            ML_KEM: {
              family: "ML-KEM",
              algorithm: "ML-KEM",
              key_bits: null,
              function: "key_exchange"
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
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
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
    },
    {
      api: "KMS().encapsulate",
      operation: "kem",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncapsulationAlgorithm"
          },
          names: {
            ML_KEM: {
              family: "ML-KEM",
              algorithm: "ML-KEM",
              key_bits: null,
              function: "key_exchange"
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
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KMS().decapsulate",
      operation: "kem",
      protocol: "KMS (AWS KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "EncapsulationAlgorithm"
          },
          names: {
            ML_KEM: {
              family: "ML-KEM",
              algorithm: "ML-KEM",
              key_bits: null,
              function: "key_exchange"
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
            SM2PKE: {
              family: "SM2",
              algorithm: "SM2 public-key encryption",
              key_bits: 256,
              function: "public_key_encryption"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "GenerateDataKeyCommand",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "GenerateDataKeyWithoutPlaintextCommand",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "GenerateRandomCommand",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "GenerateMacCommand",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "VerifyMacCommand",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KMS().generateDataKey",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KMS().generateDataKeyWithoutPlaintext",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KMS().generateRandom",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KMS().generateMac",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KMS().verifyMac",
      operation: "other",
      scope: "symmetric"
    }
  ],
  inert: [
    "KMSClient",
    "KMS",
    "KMSClient().send",
    "KMS().send",
    "GetPublicKeyCommand",
    "DescribeKeyCommand",
    "ListKeysCommand",
    "ListAliasesCommand",
    "KMS().getPublicKey",
    "KMS().describeKey",
    "KMS().listKeys",
    "KMS().listAliases"
  ]
};

/**
 * @aws-sdk/client-kms. A request is a command sent with `client.send(new SignCommand(input))`, or a method of the
 * aggregated `KMS` client (`new KMS(config).sign(input)`). The key stays in KMS; the code names the algorithm in
 * `SigningAlgorithm`, `EncryptionAlgorithm`, `KeySpec`, `KeyPairSpec`, `KeyAgreementAlgorithm` or `EncapsulationAlgorithm`.
 */
export function awsSdkClientKms() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default awsSdkClientKms;

import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@google-cloud/kms",
    ecosystem: "npm",
    modules: [
      "@google-cloud/kms"
    ],
    modeledFor: "5.x"
  },
  types: {
    "KeyManagementServiceClient()": [
      "KeyManagementServiceClient"
    ]
  },
  crypto: [
    {
      api: "KeyManagementServiceClient().createCryptoKey",
      operation: "keygen",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: [
              "cryptoKey",
              "versionTemplate",
              "algorithm"
            ]
          },
          names: {
            RSA_SIGN_PSS_2048_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 2048,
              function: "signature"
            },
            RSA_SIGN_PKCS1_2048_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 2048,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_2048: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 2048,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_2048_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 2048,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_2048_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 2048,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_3072_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 3072,
              function: "signature"
            },
            RSA_SIGN_PKCS1_3072_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 3072,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_3072: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 3072,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_3072_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_3072_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_4096_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_PKCS1_4096_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_4096: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 4096,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_4096_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_4096_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_4096_SHA512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_PKCS1_4096_SHA512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: 4096,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_4096_SHA512: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-512",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            EC_SIGN_P256_SHA256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            EC_SIGN_P384_SHA384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            EC_SIGN_SECP256K1_SHA256: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            EC_SIGN_ED25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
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
            },
            KEM_XWING: {
              family: "X-Wing",
              algorithm: "X-Wing (ML-KEM-768 + X25519)",
              key_bits: null,
              function: "key_exchange"
            },
            PQ_SIGN_ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_44_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_65_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_87_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_SLH_DSA_SHA2_128S: {
              family: "SLH-DSA",
              algorithm: "SLH-DSA-SHA2-128s",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_HASH_SLH_DSA_SHA2_128S_SHA256: {
              family: "SLH-DSA",
              algorithm: "HashSLH-DSA-SHA2-128s with SHA-256",
              key_bits: null,
              function: "signature"
            },
            GOOGLE_SYMMETRIC_ENCRYPTION: "symmetric",
            EXTERNAL_SYMMETRIC_ENCRYPTION: "symmetric",
            AES_128_GCM: "symmetric",
            AES_256_GCM: "symmetric",
            AES_128_CBC: "symmetric",
            AES_256_CBC: "symmetric",
            AES_128_CTR: "symmetric",
            AES_256_CTR: "symmetric",
            AES_256_KWP: "symmetric",
            HMAC_SHA1: "symmetric",
            HMAC_SHA224: "symmetric",
            HMAC_SHA256: "symmetric",
            HMAC_SHA384: "symmetric",
            HMAC_SHA512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyManagementServiceClient().createCryptoKeyVersion",
      operation: "keygen",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use",
      note: "the key's version template decides the algorithm"
    },
    {
      api: "KeyManagementServiceClient().importCryptoKeyVersion",
      operation: "key-import",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            RSA_SIGN_PSS_2048_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 2048,
              function: "signature"
            },
            RSA_SIGN_PKCS1_2048_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 2048,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_2048: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 2048,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_2048_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 2048,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_2048_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 2048,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_3072_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 3072,
              function: "signature"
            },
            RSA_SIGN_PKCS1_3072_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 3072,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_3072: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 3072,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_3072_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_3072_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_4096_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_PKCS1_4096_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_4096: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 4096,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_4096_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_4096_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_4096_SHA512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_PKCS1_4096_SHA512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: 4096,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_4096_SHA512: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-512",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            EC_SIGN_P256_SHA256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            EC_SIGN_P384_SHA384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            EC_SIGN_SECP256K1_SHA256: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            EC_SIGN_ED25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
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
            },
            KEM_XWING: {
              family: "X-Wing",
              algorithm: "X-Wing (ML-KEM-768 + X25519)",
              key_bits: null,
              function: "key_exchange"
            },
            PQ_SIGN_ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_44_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_65_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_87_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_SLH_DSA_SHA2_128S: {
              family: "SLH-DSA",
              algorithm: "SLH-DSA-SHA2-128s",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_HASH_SLH_DSA_SHA2_128S_SHA256: {
              family: "SLH-DSA",
              algorithm: "HashSLH-DSA-SHA2-128s with SHA-256",
              key_bits: null,
              function: "signature"
            },
            GOOGLE_SYMMETRIC_ENCRYPTION: "symmetric",
            EXTERNAL_SYMMETRIC_ENCRYPTION: "symmetric",
            AES_128_GCM: "symmetric",
            AES_256_GCM: "symmetric",
            AES_128_CBC: "symmetric",
            AES_256_CBC: "symmetric",
            AES_128_CTR: "symmetric",
            AES_256_CTR: "symmetric",
            AES_256_KWP: "symmetric",
            HMAC_SHA1: "symmetric",
            HMAC_SHA224: "symmetric",
            HMAC_SHA256: "symmetric",
            HMAC_SHA384: "symmetric",
            HMAC_SHA512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyManagementServiceClient().importTrustedKeyWrappedCryptoKeyVersion",
      operation: "key-import",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            RSA_SIGN_PSS_2048_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 2048,
              function: "signature"
            },
            RSA_SIGN_PKCS1_2048_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 2048,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_2048: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 2048,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_2048_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 2048,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_2048_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 2048,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_3072_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 3072,
              function: "signature"
            },
            RSA_SIGN_PKCS1_3072_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 3072,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_3072: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 3072,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_3072_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_3072_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_4096_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_PKCS1_4096_SHA256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_RAW_PKCS1_4096: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 without a digest prefix",
              key_bits: 4096,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_4096_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_DECRYPT_OAEP_4096_SHA1: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_SIGN_PSS_4096_SHA512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: 4096,
              function: "signature"
            },
            RSA_SIGN_PKCS1_4096_SHA512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: 4096,
              function: "signature"
            },
            RSA_DECRYPT_OAEP_4096_SHA512: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-512",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            EC_SIGN_P256_SHA256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            EC_SIGN_P384_SHA384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            EC_SIGN_SECP256K1_SHA256: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            EC_SIGN_ED25519: {
              family: "EdDSA",
              algorithm: "Ed25519",
              parameters: "Ed25519",
              key_bits: 256,
              function: "signature"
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
            },
            KEM_XWING: {
              family: "X-Wing",
              algorithm: "X-Wing (ML-KEM-768 + X25519)",
              key_bits: null,
              function: "key_exchange"
            },
            PQ_SIGN_ML_DSA_44: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_44_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-44 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_65: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_65_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-65 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_87: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_ML_DSA_87_EXTERNAL_MU: {
              family: "ML-DSA",
              algorithm: "ML-DSA-87 (external mu)",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_SLH_DSA_SHA2_128S: {
              family: "SLH-DSA",
              algorithm: "SLH-DSA-SHA2-128s",
              key_bits: null,
              function: "signature"
            },
            PQ_SIGN_HASH_SLH_DSA_SHA2_128S_SHA256: {
              family: "SLH-DSA",
              algorithm: "HashSLH-DSA-SHA2-128s with SHA-256",
              key_bits: null,
              function: "signature"
            },
            GOOGLE_SYMMETRIC_ENCRYPTION: "symmetric",
            EXTERNAL_SYMMETRIC_ENCRYPTION: "symmetric",
            AES_128_GCM: "symmetric",
            AES_256_GCM: "symmetric",
            AES_128_CBC: "symmetric",
            AES_256_CBC: "symmetric",
            AES_128_CTR: "symmetric",
            AES_256_CTR: "symmetric",
            AES_256_KWP: "symmetric",
            HMAC_SHA1: "symmetric",
            HMAC_SHA224: "symmetric",
            HMAC_SHA256: "symmetric",
            HMAC_SHA384: "symmetric",
            HMAC_SHA512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use",
      note: "a key wrapped on premises with a trusted wrapping key; `algorithm` names the imported key's algorithm"
    },
    {
      api: "KeyManagementServiceClient().createImportJob",
      operation: "key-import",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: [
              "importJob",
              "importMethod"
            ]
          },
          names: {
            RSA_OAEP_3072_SHA1_AES_256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1 and AES-256 key wrap",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_OAEP_3072_SHA256_AES_256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256 and AES-256 key wrap",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_OAEP_3072_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 3072,
              function: "public_key_encryption"
            },
            RSA_OAEP_4096_SHA1_AES_256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-1 and AES-256 key wrap",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_OAEP_4096_SHA256_AES_256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256 and AES-256 key wrap",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            RSA_OAEP_4096_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: 4096,
              function: "public_key_encryption"
            },
            HPKE_KEM_ML_KEM_768_HKDF_SHA256_AES_256_GCM: {
              family: "ML-KEM",
              algorithm: "ML-KEM-768",
              key_bits: null,
              function: "key_exchange"
            },
            HPKE_KEM_ML_KEM_1024_HKDF_SHA256_AES_256_GCM: {
              family: "ML-KEM",
              algorithm: "ML-KEM-1024",
              key_bits: null,
              function: "key_exchange"
            },
            HPKE_KEM_XWING_HKDF_SHA256_AES_256_GCM: {
              family: "X-Wing",
              algorithm: "X-Wing (ML-KEM-768 + X25519)",
              key_bits: null,
              function: "key_exchange"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use",
      note: "the import method is not a literal in reach"
    },
    {
      api: "KeyManagementServiceClient().asymmetricSign",
      operation: "sign",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyManagementServiceClient().asymmetricDecrypt",
      operation: "decrypt",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyManagementServiceClient().decapsulate",
      operation: "kem",
      protocol: "KMS (Google Cloud KMS)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyManagementServiceClient().encrypt",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().decrypt",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().rawEncrypt",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().rawDecrypt",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().macSign",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().macVerify",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().generateRandomBytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "KeyManagementServiceClient().exportTrustedKeyWrappedCryptoKeyVersion",
      operation: "other",
      scope: "symmetric"
    }
  ],
  inert: [
    "KeyManagementServiceClient",
    "KeyManagementServiceClient().getPublicKey",
    "KeyManagementServiceClient().cryptoKeyPath",
    "KeyManagementServiceClient().cryptoKeyVersionPath",
    "KeyManagementServiceClient().keyRingPath",
    "KeyManagementServiceClient().locationPath",
    "KeyManagementServiceClient().createKeyRing",
    "KeyManagementServiceClient().listCryptoKeys"
  ]
};

/**
 * @google-cloud/kms 5. `createCryptoKey` names the algorithm of a key in `cryptoKey.versionTemplate.algorithm`
 * (a `CryptoKeyVersionAlgorithm`). `asymmetricSign`, `asymmetricDecrypt` and `decapsulate` use a key version KMS
 * holds: the version decides the algorithm.
 */
export function googleCloudKms() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleCloudKms;

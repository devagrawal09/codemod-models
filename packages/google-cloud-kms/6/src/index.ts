import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@google-cloud/kms",
    ecosystem: "npm",
    modules: [
      "@google-cloud/kms"
    ],
    modeledFor: "6.x"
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
            RSA_DECRYPT_OAEP_2048_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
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
            RSA_DECRYPT_OAEP_3072_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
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
            RSA_DECRYPT_OAEP_4096_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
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
            GOOGLE_SYMMETRIC_ENCRYPTION: "symmetric",
            HMAC_SHA256: "symmetric",
            AES_256_GCM: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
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
            RSA_DECRYPT_OAEP_2048_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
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
            RSA_DECRYPT_OAEP_3072_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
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
            RSA_DECRYPT_OAEP_4096_SHA256: {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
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
            GOOGLE_SYMMETRIC_ENCRYPTION: "symmetric",
            HMAC_SHA256: "symmetric",
            AES_256_GCM: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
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
    "KeyManagementServiceClient().createCryptoKeyVersion",
    "KeyManagementServiceClient().listCryptoKeys"
  ]
};

/**
 * @google-cloud/kms. `createCryptoKey` names the algorithm of a key in `cryptoKey.versionTemplate.algorithm`.
 * `asymmetricSign` and `asymmetricDecrypt` use a key version KMS holds: the version decides the algorithm.
 */
export function googleCloudKms() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleCloudKms;

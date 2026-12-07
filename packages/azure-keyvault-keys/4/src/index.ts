import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@azure/keyvault-keys",
    ecosystem: "npm",
    modules: [
      "@azure/keyvault-keys"
    ],
    modeledFor: "4.x"
  },
  types: {
    "CryptographyClient()": [
      "CryptographyClient"
    ],
    "KeyClient()": [
      "KeyClient"
    ]
  },
  crypto: [
    {
      api: "CryptographyClient().encrypt",
      operation: "encrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().decrypt",
      operation: "decrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().wrapKey",
      operation: "encrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().unwrapKey",
      operation: "decrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().sign",
      operation: "sign",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().verify",
      operation: "verify",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().signData",
      operation: "sign",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "CryptographyClient().verifyData",
      operation: "verify",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().encrypt",
      operation: "encrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().decrypt",
      operation: "decrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().wrapKey",
      operation: "encrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().unwrapKey",
      operation: "decrypt",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().sign",
      operation: "sign",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().verify",
      operation: "verify",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().signData",
      operation: "sign",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().getCryptographyClient().verifyData",
      operation: "verify",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "algorithm"
          },
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        },
        {
          from: 0,
          names: {
            "RSA-OAEP": {
              family: "RSA",
              algorithm: "RSA-OAEP",
              key_bits: null,
              function: "public_key_encryption"
            },
            "RSA-OAEP-256": {
              family: "RSA",
              algorithm: "RSA-OAEP with SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA1_5: {
              family: "RSA",
              algorithm: "RSAES-PKCS1-v1_5",
              key_bits: null,
              function: "public_key_encryption"
            },
            RS256: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            RS384: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-384",
              key_bits: null,
              function: "signature"
            },
            RS512: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            RSNULL: {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 over a caller-supplied digest (no hash)",
              key_bits: null,
              function: "signature"
            },
            PS256: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            PS384: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-384",
              key_bits: null,
              function: "signature"
            },
            PS512: {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-512",
              key_bits: null,
              function: "signature"
            },
            ES256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 with SHA-256",
              parameters: "P-256",
              key_bits: 256,
              function: "signature"
            },
            ES384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 with SHA-384",
              parameters: "P-384",
              key_bits: 384,
              function: "signature"
            },
            ES512: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 with SHA-512",
              parameters: "P-521",
              key_bits: 521,
              function: "signature"
            },
            ES256K: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 with SHA-256",
              parameters: "secp256k1",
              key_bits: 256,
              function: "signature"
            },
            A128GCM: "symmetric",
            A192GCM: "symmetric",
            A256GCM: "symmetric",
            A128KW: "symmetric",
            A192KW: "symmetric",
            A256KW: "symmetric",
            A128CBC: "symmetric",
            A192CBC: "symmetric",
            A256CBC: "symmetric",
            A128CBCPAD: "symmetric",
            A192CBCPAD: "symmetric",
            A256CBCPAD: "symmetric",
            CKM_AES_KEY_WRAP: "symmetric",
            CKM_AES_KEY_WRAP_PAD: "symmetric",
            HS256: "symmetric",
            HS384: "symmetric",
            HS512: "symmetric"
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().createRsaKey",
      operation: "keygen",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA key pair",
            key_bits: null,
            function: "other"
          }
        }
      ],
      keySize: {
        arg: 1,
        option: "keySize"
      },
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().createEcKey",
      operation: "keygen",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "EC key pair",
            key_bits: null,
            function: "other"
          }
        }
      ],
      curve: {
        arg: 1,
        option: "curve"
      },
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().createKey",
      operation: "keygen",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: 1,
          names: {
            RSA: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            "RSA-HSM": {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            EC: {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            "EC-HSM": {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            oct: "symmetric",
            "oct-HSM": "symmetric"
          }
        }
      ],
      keySize: {
        arg: 2,
        option: "keySize"
      },
      curve: {
        arg: 2,
        option: "curve"
      },
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "KeyClient().importKey",
      operation: "key-import",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 1,
            option: "kty"
          },
          names: {
            RSA: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            "RSA-HSM": {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            EC: {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            "EC-HSM": {
              family: "ECDSA",
              algorithm: "EC key pair",
              key_bits: null,
              function: "other"
            },
            oct: "symmetric",
            "oct-HSM": "symmetric"
          }
        }
      ],
      curve: {
        arg: 1,
        option: "crv"
      },
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use",
      note: "the JWK's `kty` is not a literal in reach"
    },
    {
      api: "KeyClient().releaseKey",
      operation: "key-export",
      protocol: "KMS (Azure Key Vault)",
      algorithm: [
        {
          from: {
            arg: 2,
            option: "algorithm"
          },
          names: {
            CKM_RSA_AES_KEY_WRAP: {
              family: "RSA",
              algorithm: "RSA-OAEP with AES key wrap (CKM_RSA_AES_KEY_WRAP)",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA_AES_KEY_WRAP_256: {
              family: "RSA",
              algorithm: "RSA-OAEP with AES key wrap, SHA-256",
              key_bits: null,
              function: "public_key_encryption"
            },
            RSA_AES_KEY_WRAP_384: {
              family: "RSA",
              algorithm: "RSA-OAEP with AES key wrap, SHA-384",
              key_bits: null,
              function: "public_key_encryption"
            }
          }
        }
      ],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use",
      note: "exports the key wrapped for an attested environment"
    },
    {
      api: "KeyClient().createOctKey",
      operation: "keygen",
      scope: "symmetric"
    },
    {
      api: "KeyClient().getRandomBytes",
      operation: "other",
      scope: "symmetric"
    }
  ],
  inert: [
    "KeyClient",
    "CryptographyClient",
    "KeyClient().getKey",
    "KeyClient().getCryptographyClient",
    "KeyClient().beginDeleteKey",
    "KeyClient().listPropertiesOfKeys",
    "KeyClient().rotateKey"
  ]
};

/**
 * @azure/keyvault-keys. A `CryptographyClient` asks Key Vault to use a key it holds; the first argument (or the
 * `algorithm` of a parameters object) names the algorithm with a JWA name. `KeyClient.createRsaKey`,
 * `createEcKey`, `createKey` and `importKey` make or bring keys.
 */
export function azureKeyvaultKeys() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default azureKeyvaultKeys;

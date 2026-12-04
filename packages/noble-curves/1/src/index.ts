import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const NIST: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/nist.js",
      "@noble/curves/nist"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "p256.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "p256.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp256r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "p384.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp384r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "p521.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp521r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "p256_hasher",
    "p384_hasher",
    "p521_hasher"
  ]
};

const P256: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/p256.js",
      "@noble/curves/p256"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "p256.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "p256.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p256.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp256r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256r1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-256",
            parameters: "P-256",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "hashToCurve",
    "encodeToCurve"
  ]
};

const P384: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/p384.js",
      "@noble/curves/p384"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "p384.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "p384.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p384.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp384r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp384r1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-384",
            parameters: "P-384",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "hashToCurve",
    "encodeToCurve"
  ]
};

const P521: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/p521.js",
      "@noble/curves/p521"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "p521.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "p521.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "p521.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp521r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp521r1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA P-521",
            parameters: "P-521",
            key_bits: 521,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "hashToCurve",
    "encodeToCurve"
  ]
};

const SECP256K1: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/secp256k1.js",
      "@noble/curves/secp256k1"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "secp256k1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256k1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "secp256k1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256k1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256k1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "secp256k1.Signature.fromCompact",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.Signature.fromDER",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.sign().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "secp256k1.Signature.fromCompact().addRecoveryBit().recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "schnorr.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "Schnorr secp256k1 (BIP340)",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "schnorr.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "Schnorr secp256k1 (BIP340)",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "schnorr.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "Schnorr secp256k1 (BIP340)",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "schnorr.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "Schnorr secp256k1 (BIP340)",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "schnorr.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "Schnorr secp256k1 (BIP340)",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "schnorr.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "Schnorr secp256k1 (BIP340)",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    }
  ],
  inert: [
    "secp256k1_hasher",
    "hashToCurve",
    "encodeToCurve",
    "schnorr.utils.taggedHash",
    "schnorr.utils.lift_x",
    "schnorr.utils.pointToBytes"
  ]
};

const ED25519: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/ed25519.js",
      "@noble/curves/ed25519"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "ed25519.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ctx.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ctx.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ctx.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ctx.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ctx.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ctx.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ph.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ph.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ph.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ph.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ph.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed25519ph.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "x25519.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x25519.scalarMult",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x25519.scalarMultBase",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x25519.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x25519.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x25519.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x25519.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "edwardsToMontgomeryPub",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "edwardsToMontgomery",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "edwardsToMontgomeryPriv",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ed25519.utils.toMontgomery",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ed25519.utils.toMontgomerySecret",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X25519",
            algorithm: "X25519",
            parameters: "X25519",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    }
  ],
  inert: [
    "ed25519_hasher",
    "ristretto255",
    "ristretto255_hasher",
    "RistrettoPoint",
    "hashToCurve",
    "encodeToCurve",
    "hashToRistretto255",
    "hash_to_ristretto255",
    "ED25519_TORSION_SUBGROUP"
  ]
};

const ED448: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/ed448.js",
      "@noble/curves/ed448"
    ],
    modeledFor: "1.x"
  },
  crypto: [
    {
      api: "ed448.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448ph.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448ph.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448ph.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448ph.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448ph.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "ed448ph.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "x448.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x448.scalarMult",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x448.scalarMultBase",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x448.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x448.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x448.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "x448.utils.randomPrivateKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "edwardsToMontgomeryPub",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "other"
          }
        }
      ]
    },
    {
      api: "edwardsToMontgomery",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "other"
          }
        }
      ]
    },
    {
      api: "ed448.utils.toMontgomery",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "X448",
            algorithm: "X448",
            parameters: "X448",
            key_bits: 448,
            function: "other"
          }
        }
      ]
    }
  ],
  inert: [
    "ed448_hasher",
    "decaf448",
    "decaf448_hasher",
    "DecafPoint",
    "E448",
    "hashToCurve",
    "encodeToCurve",
    "hashToDecaf448",
    "hash_to_decaf448",
    "ED448_TORSION_SUBGROUP"
  ]
};

/**
 * @noble/curves 1. The package root throws: curves come from subpaths, with or without `.js`
 * (`@noble/curves/secp256k1`, `nist`, `p256`, `p384`, `p521`, `ed25519`, `ed448`). Each export is one curve, so the name
 * fixes the algorithm: `p256.sign` is ECDSA P-256, `ed25519.sign` is Ed25519, `x25519.getSharedSecret` is X25519.
 * The 1.x names `secp256r1`, `utils.randomPrivateKey`, `Signature.fromCompact` and `Signature.fromDER` are listed.
 */
export function nobleCurves() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [NIST, P256, P384, P521, SECP256K1, ED25519, ED448],
  };
}

export default nobleCurves;

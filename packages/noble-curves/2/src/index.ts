import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves"
    ],
    modeledFor: "2.x"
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
    }
  ]
};

/**
 * @noble/curves. Each export is one curve (`p256`, `secp256k1`, `ed25519`, `x25519`, ...), so the name fixes the
 * algorithm: `p256.sign` is ECDSA P-256, `ed25519.sign` is Ed25519, `x25519.getSharedSecret` is X25519.
 */
export function nobleCurves() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nobleCurves;

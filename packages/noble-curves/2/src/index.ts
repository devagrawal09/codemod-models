import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const NIST: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/nist.js",
      "@noble/curves/nist"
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
    }
  ],
  inert: [
    "p256_hasher",
    "p384_hasher",
    "p521_hasher"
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
    modeledFor: "2.x"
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
    }
  ],
  inert: [
    "secp256k1_hasher"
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
    modeledFor: "2.x"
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
    }
  ],
  inert: [
    "ed25519_hasher",
    "ristretto255",
    "ristretto255_hasher"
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
    modeledFor: "2.x"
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
    }
  ],
  inert: [
    "ed448_hasher",
    "decaf448",
    "decaf448_hasher"
  ]
};

const MISC: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/misc.js",
      "@noble/curves/misc"
    ],
    modeledFor: "2.x"
  },
  crypto: [
    {
      api: "brainpoolP256r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP256r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP256r1",
            parameters: "brainpoolP256r1",
            key_bits: 256,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP384r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP384r1",
            parameters: "brainpoolP384r1",
            key_bits: 384,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.sign",
      operation: "sign",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.verify",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.recoverPublicKey",
      operation: "verify",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.getPublicKey",
      operation: "key-export",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.getSharedSecret",
      operation: "key-agreement",
      algorithm: [
        {
          fixed: {
            family: "ECDH",
            algorithm: "ECDH brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "key_exchange"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.utils.randomSecretKey",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "other"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.Signature.fromBytes",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "signature"
          }
        }
      ]
    },
    {
      api: "brainpoolP512r1.Signature.fromHex",
      operation: "other",
      algorithm: [
        {
          fixed: {
            family: "ECDSA",
            algorithm: "ECDSA brainpoolP512r1",
            parameters: "brainpoolP512r1",
            key_bits: 512,
            function: "signature"
          }
        }
      ]
    }
  ]
};

const WEBCRYPTO: LibrarySecurity = {
  library: {
    name: "@noble/curves",
    ecosystem: "npm",
    modules: [
      "@noble/curves/webcrypto.js",
      "@noble/curves/webcrypto"
    ],
    modeledFor: "2.x"
  },
  crypto: [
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
      api: "ed25519.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed25519",
            parameters: "Ed25519",
            key_bits: 256,
            function: "other"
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
            function: "other"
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
            function: "other"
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
      api: "ed448.keygen",
      operation: "keygen",
      algorithm: [
        {
          fixed: {
            family: "EdDSA",
            algorithm: "Ed448",
            parameters: "Ed448",
            key_bits: 448,
            function: "other"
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
            function: "other"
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
            function: "other"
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
      api: "x25519.keygen",
      operation: "keygen",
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
      api: "x25519.getPublicKey",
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
      api: "x25519.utils.randomSecretKey",
      operation: "keygen",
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
      api: "x448.keygen",
      operation: "keygen",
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
      api: "x448.getPublicKey",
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
      api: "x448.utils.randomSecretKey",
      operation: "keygen",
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
    }
  ]
};

/**
 * @noble/curves 2. The package root exports nothing: curves come from subpaths (`@noble/curves/nist.js`,
 * `secp256k1.js`, `ed25519.js`, `ed448.js`, `misc.js`, `webcrypto.js`). Each export is one curve, so the name
 * fixes the algorithm: `p256.sign` is ECDSA P-256, `ed25519.sign` is Ed25519, `x25519.getSharedSecret` is X25519.
 */
export function nobleCurves() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [NIST, SECP256K1, ED25519, ED448, MISC, WEBCRYPTO],
  };
}

export default nobleCurves;

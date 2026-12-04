import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "tweetnacl",
    ecosystem: "npm",
    modules: [
      "tweetnacl"
    ],
    modeledFor: "0.14.x"
  },
  crypto: [
    {
      api: "sign",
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
      api: "sign.detached",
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
      api: "sign.open",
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
      api: "sign.detached.verify",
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
      api: "sign.keyPair",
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
      api: "sign.keyPair.fromSecretKey",
      operation: "key-import",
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
      api: "sign.keyPair.fromSeed",
      operation: "key-import",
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
      api: "box",
      operation: "encrypt",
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
      api: "box.open",
      operation: "decrypt",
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
      api: "box.before",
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
      api: "scalarMult",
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
      api: "scalarMult.base",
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
      api: "box.keyPair",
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
      api: "box.keyPair.fromSecretKey",
      operation: "key-import",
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
      api: "secretbox",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "secretbox.open",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "box.after",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "box.open.after",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "hash",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "randomBytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "verify",
      operation: "other",
      scope: "symmetric",
      note: "a constant-time comparison of two byte arrays"
    },
    {
      api: "setPRNG",
      operation: "other",
      scope: "symmetric"
    }
  ]
};

/**
 * TweetNaCl 0.14 (CommonJS: the module is the `nacl` object). The library fixes every algorithm: `nacl.sign` is
 * Ed25519, `nacl.box` and `nacl.scalarMult` are X25519. `nacl.secretbox`, `nacl.hash`, `nacl.randomBytes` and
 * `nacl.verify` (a constant-time comparison) are not public-key operations.
 */
export function tweetnacl() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default tweetnacl;

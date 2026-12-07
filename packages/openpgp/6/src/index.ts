import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "openpgp",
    ecosystem: "npm",
    modules: [
      "openpgp"
    ],
    modeledFor: "6.x"
  },
  crypto: [
    {
      api: "generateKey",
      operation: "keygen",
      function: "other",
      protocol: "OpenPGP",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "curve"
          },
          names: {
            nistP256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 + ECDH P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            p256: {
              family: "ECDSA",
              algorithm: "ECDSA P-256 + ECDH P-256",
              parameters: "P-256",
              key_bits: 256,
              function: "other"
            },
            nistP384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 + ECDH P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            p384: {
              family: "ECDSA",
              algorithm: "ECDSA P-384 + ECDH P-384",
              parameters: "P-384",
              key_bits: 384,
              function: "other"
            },
            nistP521: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 + ECDH P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            p521: {
              family: "ECDSA",
              algorithm: "ECDSA P-521 + ECDH P-521",
              parameters: "P-521",
              key_bits: 521,
              function: "other"
            },
            secp256k1: {
              family: "ECDSA",
              algorithm: "ECDSA secp256k1 + ECDH secp256k1",
              parameters: "secp256k1",
              key_bits: 256,
              function: "other"
            },
            brainpoolP256r1: {
              family: "ECDSA",
              algorithm: "ECDSA brainpoolP256r1 + ECDH brainpoolP256r1",
              parameters: "brainpoolP256r1",
              key_bits: 256,
              function: "other"
            },
            brainpoolP384r1: {
              family: "ECDSA",
              algorithm: "ECDSA brainpoolP384r1 + ECDH brainpoolP384r1",
              parameters: "brainpoolP384r1",
              key_bits: 384,
              function: "other"
            },
            brainpoolP512r1: {
              family: "ECDSA",
              algorithm: "ECDSA brainpoolP512r1 + ECDH brainpoolP512r1",
              parameters: "brainpoolP512r1",
              key_bits: 512,
              function: "other"
            },
            ed25519Legacy: {
              family: "EdDSA",
              algorithm: "EdDSA Ed25519 (legacy) + ECDH Curve25519",
              parameters: "Curve25519",
              key_bits: 256,
              function: "other"
            },
            ed25519: {
              family: "EdDSA",
              algorithm: "EdDSA Ed25519 (legacy) + ECDH Curve25519",
              parameters: "Curve25519",
              key_bits: 256,
              function: "other"
            },
            curve25519Legacy: {
              family: "EdDSA",
              algorithm: "EdDSA Ed25519 (legacy) + ECDH Curve25519",
              parameters: "Curve25519",
              key_bits: 256,
              function: "other"
            },
            curve25519: {
              family: "EdDSA",
              algorithm: "EdDSA Ed25519 (legacy) + ECDH Curve25519",
              parameters: "Curve25519",
              key_bits: 256,
              function: "other"
            }
          }
        },
        {
          from: {
            arg: 0,
            option: "type"
          },
          names: {
            rsa: {
              family: "RSA",
              algorithm: "RSA key pair",
              key_bits: null,
              function: "other"
            },
            curve25519: {
              family: "EdDSA",
              algorithm: "Ed25519 + X25519",
              parameters: "Curve25519",
              key_bits: 256,
              function: "other"
            },
            curve448: {
              family: "EdDSA",
              algorithm: "Ed448 + X448",
              parameters: "Curve448",
              key_bits: 448,
              function: "other"
            },
            ecc: {
              family: "EdDSA",
              algorithm: "EdDSA Ed25519 (legacy) + ECDH Curve25519",
              parameters: "Curve25519",
              key_bits: 256,
              function: "other"
            }
          }
        }
      ],
      keySize: {
        arg: 0,
        option: "rsaBits"
      },
      note: "no type or curve: openpgp 6 makes an EdDSA Ed25519 (legacy) primary key with an ECDH Curve25519 subkey (type 'ecc', curve 'curve25519Legacy'), or Ed25519 / X25519 keys when config.v6Keys is set (dist/node/openpgp.mjs:18740-18750; v6Keys defaults to false, openpgp.mjs:1566); rsaBits defaults to 4096 (openpgp.mjs:18740) and must be at least config.minRSABits 2047 (openpgp.mjs:1654); subkeys default to the primary key's options"
    },
    {
      api: "readKey",
      operation: "key-import",
      function: "other",
      protocol: "OpenPGP",
      note: "the armored or binary key decides the algorithm"
    },
    {
      api: "readKeys",
      operation: "key-import",
      function: "other",
      protocol: "OpenPGP",
      note: "the armored or binary key decides the algorithm"
    },
    {
      api: "readPrivateKey",
      operation: "key-import",
      function: "other",
      protocol: "OpenPGP",
      note: "the armored or binary key decides the algorithm"
    },
    {
      api: "readPrivateKeys",
      operation: "key-import",
      function: "other",
      protocol: "OpenPGP",
      note: "the armored or binary key decides the algorithm"
    },
    {
      api: "encrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "encryptionKeys"
      },
      note: "the recipients' keys (with only `passwords` the message is encrypted symmetrically) decide the algorithm: read from armored or binary key data, or made by generateKey",
      payload: {
        arg: 0,
        option: "message"
      }
    },
    {
      api: "decrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "decryptionKeys"
      },
      note: "the decryption keys (with only `passwords` or `sessionKeys` it is symmetric) decide the algorithm: read from armored or binary key data, or made by generateKey"
    },
    {
      api: "sign",
      operation: "sign",
      function: "signature",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "signingKeys"
      },
      note: "the signing keys decide the algorithm: read from armored or binary key data, or made by generateKey",
      payload: {
        arg: 0,
        option: "message"
      }
    },
    {
      api: "verify",
      operation: "verify",
      function: "signature",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "verificationKeys"
      },
      note: "the verification keys decide the algorithm: read from armored or binary key data, or made by generateKey"
    },
    {
      api: "encryptSessionKey",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "encryptionKeys"
      },
      note: "the recipients' keys (with only `passwords` it is symmetric) decide the algorithm: read from armored or binary key data, or made by generateKey"
    },
    {
      api: "decryptSessionKeys",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "decryptionKeys"
      },
      note: "the decryption keys (with only `passwords` it is symmetric) decide the algorithm: read from armored or binary key data, or made by generateKey"
    },
    {
      api: "reformatKey",
      operation: "sign",
      function: "signature",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "privateKey"
      },
      note: "the private key's decide the algorithm: read from armored or binary key data, or made by generateKey"
    },
    {
      api: "revokeKey",
      operation: "sign",
      function: "signature",
      protocol: "OpenPGP",
      algorithm: [
        {
          fromKey: true
        }
      ],
      key: {
        arg: 0,
        option: "key"
      },
      note: "the key's decide the algorithm: read from armored or binary key data, or made by generateKey"
    },
    {
      api: "generateSessionKey",
      operation: "other",
      scope: "symmetric",
      note: "a symmetric session key; the cipher comes from the recipients' preferences"
    },
    {
      api: "encryptKey",
      operation: "other",
      scope: "symmetric",
      note: "protects a private key with a passphrase (S2K and a symmetric cipher)"
    },
    {
      api: "decryptKey",
      operation: "other",
      scope: "symmetric",
      note: "unlocks a passphrase-protected private key"
    }
  ],
  inert: [
    "readMessage",
    "createMessage",
    "readCleartextMessage",
    "createCleartextMessage",
    "readSignature",
    "enums.read",
    "enums.write"
  ]
};

/**
 * OpenPGP.js 6. `generateKey({ type, curve, rsaBits })` makes a key pair (default: EdDSA Ed25519 legacy with an ECDH
 * Curve25519 subkey, or Ed25519/X25519 v6 keys with `config.v6Keys`; RSA 4096 bits); `encrypt`, `decrypt`, `sign` and
 * `verify` use the keys in their options, so the keys decide.
 */
export function openpgp() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default openpgp;

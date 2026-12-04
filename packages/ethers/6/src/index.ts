import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ethers",
    ecosystem: "npm",
    modules: [
      "ethers"
    ],
    modeledFor: "6.x"
  },
  types: {
    "Wallet()": [
      "Wallet",
      "BaseWallet"
    ],
    "HDNodeWallet.fromPhrase()": [
      "HDNodeWallet"
    ],
    "SigningKey()": [
      "SigningKey"
    ],
    "BrowserProvider().getSigner()": [
      "JsonRpcSigner"
    ]
  },
  crypto: [
    {
      api: "Wallet",
      operation: "key-import",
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
      ],
      key: 0
    },
    {
      api: "Wallet.createRandom",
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
      api: "HDNodeWallet.createRandom",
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
      api: "Wallet.fromPhrase",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "HDNodeWallet.fromPhrase",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "HDNodeWallet.fromMnemonic",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "HDNodeWallet.fromSeed",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "HDNodeWallet.fromExtendedKey",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "Wallet.fromEncryptedJson",
      operation: "key-import",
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
      ],
      note: "decrypts a JSON keystore holding a secp256k1 key"
    },
    {
      api: "Wallet.fromEncryptedJsonSync",
      operation: "key-import",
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
      ],
      note: "decrypts a JSON keystore holding a secp256k1 key"
    },
    {
      api: "Wallet().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "Wallet().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "Wallet().signTransaction",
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
      api: "Wallet().signTypedData",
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
      api: "Wallet().authorize",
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
      api: "Wallet().authorizeSync",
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
      api: "Wallet().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "Wallet().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "Wallet.createRandom().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "Wallet.createRandom().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "Wallet.createRandom().signTransaction",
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
      api: "Wallet.createRandom().signTypedData",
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
      api: "Wallet.createRandom().authorize",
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
      api: "Wallet.createRandom().authorizeSync",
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
      api: "Wallet.createRandom().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "Wallet.createRandom().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "Wallet.fromPhrase().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "Wallet.fromPhrase().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "Wallet.fromPhrase().signTransaction",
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
      api: "Wallet.fromPhrase().signTypedData",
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
      api: "Wallet.fromPhrase().authorize",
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
      api: "Wallet.fromPhrase().authorizeSync",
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
      api: "Wallet.fromPhrase().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "Wallet.fromPhrase().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.createRandom().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.createRandom().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.createRandom().signTransaction",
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
      api: "HDNodeWallet.createRandom().signTypedData",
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
      api: "HDNodeWallet.createRandom().authorize",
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
      api: "HDNodeWallet.createRandom().authorizeSync",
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
      api: "HDNodeWallet.createRandom().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.createRandom().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromPhrase().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromPhrase().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromPhrase().signTransaction",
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
      api: "HDNodeWallet.fromPhrase().signTypedData",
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
      api: "HDNodeWallet.fromPhrase().authorize",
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
      api: "HDNodeWallet.fromPhrase().authorizeSync",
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
      api: "HDNodeWallet.fromPhrase().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromPhrase().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromMnemonic().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromMnemonic().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromMnemonic().signTransaction",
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
      api: "HDNodeWallet.fromMnemonic().signTypedData",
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
      api: "HDNodeWallet.fromMnemonic().authorize",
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
      api: "HDNodeWallet.fromMnemonic().authorizeSync",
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
      api: "HDNodeWallet.fromMnemonic().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromMnemonic().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromSeed().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromSeed().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromSeed().signTransaction",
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
      api: "HDNodeWallet.fromSeed().signTypedData",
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
      api: "HDNodeWallet.fromSeed().authorize",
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
      api: "HDNodeWallet.fromSeed().authorizeSync",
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
      api: "HDNodeWallet.fromSeed().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromSeed().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromExtendedKey().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromExtendedKey().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "HDNodeWallet.fromExtendedKey().signTransaction",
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
      api: "HDNodeWallet.fromExtendedKey().signTypedData",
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
      api: "HDNodeWallet.fromExtendedKey().authorize",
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
      api: "HDNodeWallet.fromExtendedKey().authorizeSync",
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
      api: "HDNodeWallet.fromExtendedKey().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "HDNodeWallet.fromExtendedKey().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "SigningKey",
      operation: "key-import",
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
      ],
      key: 0
    },
    {
      api: "SigningKey().sign",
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
      ],
      payload: 0
    },
    {
      api: "SigningKey().computeSharedSecret",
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
      api: "SigningKey.computePublicKey",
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
      ],
      key: 0
    },
    {
      api: "SigningKey.recoverPublicKey",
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
      api: "verifyMessage",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "verifyTypedData",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "verifyAuthorization",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "recoverAddress",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "computeAddress",
      operation: "other",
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
      ],
      key: 0
    },
    {
      api: "BrowserProvider().getSigner().signMessage",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "BrowserProvider().getSigner().signTransaction",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "BrowserProvider().getSigner().signTypedData",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "JsonRpcProvider().getSigner().signMessage",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "JsonRpcProvider().getSigner().signTransaction",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "JsonRpcProvider().getSigner().signTypedData",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "keccak256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "sha256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "sha512",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ripemd160",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "computeHmac",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "pbkdf2",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "scrypt",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "scryptSync",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "randomBytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "hashMessage",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "id",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "solidityPackedKeccak256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "solidityPackedSha256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "TypedDataEncoder.hash",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "hashAuthorization",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "encryptKeystoreJson",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "encryptKeystoreJsonSync",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "decryptKeystoreJson",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "decryptKeystoreJsonSync",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.Wallet",
      operation: "key-import",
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
      ],
      key: 0
    },
    {
      api: "ethers.Wallet.createRandom",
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
      api: "ethers.HDNodeWallet.createRandom",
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
      api: "ethers.Wallet.fromPhrase",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "ethers.HDNodeWallet.fromPhrase",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "ethers.HDNodeWallet.fromMnemonic",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "ethers.HDNodeWallet.fromSeed",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "ethers.HDNodeWallet.fromExtendedKey",
      operation: "key-import",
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
      ],
      note: "an HD (BIP-32) secp256k1 key"
    },
    {
      api: "ethers.Wallet.fromEncryptedJson",
      operation: "key-import",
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
      ],
      note: "decrypts a JSON keystore holding a secp256k1 key"
    },
    {
      api: "ethers.Wallet.fromEncryptedJsonSync",
      operation: "key-import",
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
      ],
      note: "decrypts a JSON keystore holding a secp256k1 key"
    },
    {
      api: "ethers.Wallet().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.Wallet().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.Wallet().signTransaction",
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
      api: "ethers.Wallet().signTypedData",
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
      api: "ethers.Wallet().authorize",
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
      api: "ethers.Wallet().authorizeSync",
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
      api: "ethers.Wallet().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.Wallet().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.Wallet.createRandom().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.Wallet.createRandom().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.Wallet.createRandom().signTransaction",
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
      api: "ethers.Wallet.createRandom().signTypedData",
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
      api: "ethers.Wallet.createRandom().authorize",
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
      api: "ethers.Wallet.createRandom().authorizeSync",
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
      api: "ethers.Wallet.createRandom().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.Wallet.createRandom().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.Wallet.fromPhrase().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.Wallet.fromPhrase().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.Wallet.fromPhrase().signTransaction",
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
      api: "ethers.Wallet.fromPhrase().signTypedData",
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
      api: "ethers.Wallet.fromPhrase().authorize",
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
      api: "ethers.Wallet.fromPhrase().authorizeSync",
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
      api: "ethers.Wallet.fromPhrase().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.Wallet.fromPhrase().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.createRandom().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.createRandom().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.createRandom().signTransaction",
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
      api: "ethers.HDNodeWallet.createRandom().signTypedData",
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
      api: "ethers.HDNodeWallet.createRandom().authorize",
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
      api: "ethers.HDNodeWallet.createRandom().authorizeSync",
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
      api: "ethers.HDNodeWallet.createRandom().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.createRandom().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromPhrase().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromPhrase().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromPhrase().signTransaction",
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
      api: "ethers.HDNodeWallet.fromPhrase().signTypedData",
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
      api: "ethers.HDNodeWallet.fromPhrase().authorize",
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
      api: "ethers.HDNodeWallet.fromPhrase().authorizeSync",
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
      api: "ethers.HDNodeWallet.fromPhrase().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromPhrase().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromMnemonic().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromMnemonic().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromMnemonic().signTransaction",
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
      api: "ethers.HDNodeWallet.fromMnemonic().signTypedData",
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
      api: "ethers.HDNodeWallet.fromMnemonic().authorize",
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
      api: "ethers.HDNodeWallet.fromMnemonic().authorizeSync",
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
      api: "ethers.HDNodeWallet.fromMnemonic().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromMnemonic().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromSeed().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromSeed().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromSeed().signTransaction",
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
      api: "ethers.HDNodeWallet.fromSeed().signTypedData",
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
      api: "ethers.HDNodeWallet.fromSeed().authorize",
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
      api: "ethers.HDNodeWallet.fromSeed().authorizeSync",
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
      api: "ethers.HDNodeWallet.fromSeed().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromSeed().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromExtendedKey().signMessage",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromExtendedKey().signMessageSync",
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
      ],
      payload: 0
    },
    {
      api: "ethers.HDNodeWallet.fromExtendedKey().signTransaction",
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
      api: "ethers.HDNodeWallet.fromExtendedKey().signTypedData",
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
      api: "ethers.HDNodeWallet.fromExtendedKey().authorize",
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
      api: "ethers.HDNodeWallet.fromExtendedKey().authorizeSync",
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
      api: "ethers.HDNodeWallet.fromExtendedKey().encrypt",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.HDNodeWallet.fromExtendedKey().encryptSync",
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
      ],
      note: "writes the key to a password-encrypted JSON keystore"
    },
    {
      api: "ethers.SigningKey",
      operation: "key-import",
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
      ],
      key: 0
    },
    {
      api: "ethers.SigningKey().sign",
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
      ],
      payload: 0
    },
    {
      api: "ethers.SigningKey().computeSharedSecret",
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
      api: "ethers.SigningKey.computePublicKey",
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
      ],
      key: 0
    },
    {
      api: "ethers.SigningKey.recoverPublicKey",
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
      api: "ethers.verifyMessage",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "ethers.verifyTypedData",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "ethers.verifyAuthorization",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "ethers.recoverAddress",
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
      ],
      note: "returns the recovered signer's address: the caller must compare it"
    },
    {
      api: "ethers.computeAddress",
      operation: "other",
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
      ],
      key: 0
    },
    {
      api: "ethers.BrowserProvider().getSigner().signMessage",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "ethers.BrowserProvider().getSigner().signTransaction",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "ethers.BrowserProvider().getSigner().signTypedData",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "ethers.JsonRpcProvider().getSigner().signMessage",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "ethers.JsonRpcProvider().getSigner().signTransaction",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "ethers.JsonRpcProvider().getSigner().signTypedData",
      operation: "sign",
      algorithm: [
        {
          protocol: {
            family: "ECDSA",
            algorithm: "ECDSA secp256k1",
            parameters: "secp256k1",
            key_bits: 256,
            function: "signature"
          },
          why: "an Ethereum account (EOA) signs with secp256k1 ECDSA; a smart-contract account (ERC-1271) may use another scheme the contract defines"
        }
      ],
      note: "the connected wallet signs"
    },
    {
      api: "ethers.keccak256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.sha256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.sha512",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.ripemd160",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.computeHmac",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.pbkdf2",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.scrypt",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.scryptSync",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.randomBytes",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.hashMessage",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.id",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.solidityPackedKeccak256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.solidityPackedSha256",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.TypedDataEncoder.hash",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.hashAuthorization",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.encryptKeystoreJson",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.encryptKeystoreJsonSync",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.decryptKeystoreJson",
      operation: "other",
      scope: "symmetric"
    },
    {
      api: "ethers.decryptKeystoreJsonSync",
      operation: "other",
      scope: "symmetric"
    }
  ],
  inert: [
    "Mnemonic",
    "Mnemonic.fromPhrase",
    "Mnemonic.fromEntropy",
    "Signature",
    "Signature.from",
    "JsonRpcProvider",
    "BrowserProvider",
    "getDefaultProvider",
    "Contract",
    "ethers.Mnemonic",
    "ethers.Signature",
    "ethers.Signature.from",
    "ethers.JsonRpcProvider",
    "ethers.BrowserProvider",
    "ethers.getDefaultProvider",
    "ethers.Contract"
  ]
};

/**
 * ethers 6. `new Wallet(privateKey)`, `Wallet.createRandom()`, `HDNodeWallet.fromPhrase(phrase)` and `new SigningKey(key)`
 * hold a secp256k1 key and sign with ECDSA (the library signs with @noble/curves `secp256k1`). `verifyMessage`,
 * `verifyTypedData` and `recoverAddress` return the recovered signer's address. Hashes and key derivation are symmetric.
 */
export function ethers() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ethers;
